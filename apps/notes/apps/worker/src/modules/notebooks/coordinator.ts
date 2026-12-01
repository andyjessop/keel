import { encodeLiveSnapshotFrame, LIVE_CLOSE } from "@keel/live/server";
import { liveNotebook } from "@keel-notes/contracts/notebooks";
import type { NotePage, PublicNoteEvent } from "@keel-notes/contracts/notes";

/**
 * The ordering rules of one notebook's live connections, with no Cloudflare
 * and no database in it. `object.ts` supplies the real sockets, the SQLite
 * store and the D1 read; the tests supply fakes and decide exactly when each
 * step finishes, which is how the awkward interleavings are checked.
 *
 * There is one coordinator per notebook, and it does one thing at a time. A
 * task is a delivery round, a socket asking for its snapshot, a recovery or a
 * revocation, and each waits for the one before it to finish, including its
 * awaits. That is the whole ordering guarantee:
 *
 * - A revocation is one task. It writes "revocation of X in progress" to the
 *   store, commits the removal in D1, closes X's sockets, records X's
 *   revocation and only then clears the mark. Every notification that arrives
 *   in the meantime is queued behind it, so no frame is sent while the removal
 *   is half done.
 * - When it finishes, the queued rounds run. Each rereads D1, so survivors get
 *   the changes that arrived during the revocation and X, no longer in the
 *   member set D1 returns, gets nothing.
 * - The newest public note event rides in the snapshot. It is handed to the
 *   object by the queue consumer, and it goes only to sockets whose person the
 *   D1 read lists as a member, like everything else a snapshot holds.
 * - The in-progress mark is persisted, so an object that is evicted halfway
 *   through wakes up knowing a revocation was cut short. It asks D1 whether the
 *   person is still a member and finishes the revocation or rolls it back.
 *
 * Nothing here ever grants access from remembered state. Who may receive a
 * frame is decided from the member set of the D1 read that produced the frame.
 * What the store remembers can only take access away.
 */

/** The headers the Worker sets when it hands an authenticated upgrade to the object. */
export const ACTOR_HEADER = "x-keel-user-id";
export const NOTEBOOK_HEADER = "x-keel-notebook-id";

/** A live connection, as the coordinator sees it. Its identity must be stable. */
export interface LiveSocket {
  readonly userId: string;
  send(text: string): void;
  close(code: number, reason: string): void;
}

/** Everything one D1 read says about a notebook: revision, who belongs and the first page. */
export interface Projection {
  notebookId: string;
  revision: number;
  membersRevision: number;
  memberIds: ReadonlySet<string>;
  notes: NotePage;
  /** The newest public note event the delivery pipeline has handed this notebook, or null. */
  lastEvent: PublicNoteEvent | null;
}

/** The revision of a projection's event, or -1 when it has none. */
const eventRevisionOf = (projection: Projection): number =>
  projection.lastEvent?.data.notebookRevision ?? -1;

/** What one socket has been sent: the snapshot revision and the revision of the event in it. */
interface Sent {
  revision: number;
  eventRevision: number;
}

/** The coordinator's own durable decisions. Synchronous, because Durable Object SQLite is. */
export interface CoordinatorStore {
  inProgress(): readonly string[];
  markInProgress(userId: string): void;
  clearInProgress(userId: string): void;
  recordRevoked(userId: string, membersRevision: number): void;
  /** The members revision at which this person was removed, if they ever were. */
  revokedAt(userId: string): number | undefined;
}

export interface CoordinatorPorts {
  store: CoordinatorStore;
  /** One D1 read of the projection and the member set, or undefined if the notebook is gone. */
  read(): Promise<Projection | undefined>;
  sockets(): readonly LiveSocket[];
}

/** What a revocation's commit reports: whether the person is now out, and at which members revision. */
export type RevocationResult =
  | { removed: true; membersRevision: number }
  | { removed: false };

/**
 * May this person receive a frame built from `projection`? Only if that read
 * lists them as a member now, and the notebook's members revision is newer
 * than the one at which they were last removed (which a re-add produces).
 */
export function mayReceive(
  projection: Projection,
  userId: string,
  store: Pick<CoordinatorStore, "revokedAt">,
): boolean {
  if (!projection.memberIds.has(userId)) {
    return false;
  }
  const removedAt = store.revokedAt(userId);
  return removedAt === undefined || projection.membersRevision > removedAt;
}

export class NotebookCoordinator {
  private tail: Promise<unknown> = Promise.resolve();
  /** A round that is queued and has not started, shared by every notification that arrives meanwhile. */
  private queuedRound: Promise<void> | undefined;
  /**
   * The newest snapshot revision, and event revision, sent to each socket.
   * Memory only: a fresh snapshot after a wake is harmless.
   */
  private readonly sent = new WeakMap<LiveSocket, Sent>();

  constructor(private readonly ports: CoordinatorPorts) {}

  /** Runs `task` after everything queued before it has finished, whether that succeeded or not. */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(task, task);
    this.tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /**
   * First thing an object does when it starts: finish or roll back any
   * revocation that was cut short. Queued, so it runs before anything else.
   */
  recover(): Promise<void> {
    return this.enqueue(() => this.settleMarks());
  }

  /**
   * The Worker says the notebook committed up to `revision`. The change is
   * delivered by rereading D1, never by trusting this number, so a duplicate
   * or out-of-order notification costs one read and sends nothing.
   */
  notify(revision: number): Promise<void> {
    return this.requestRound((sent) => (sent?.revision ?? -1) >= revision);
  }

  /**
   * The queue consumer says the notebook's object has been handed the public
   * event of `eventRevision`. A snapshot at the same notebook revision may
   * already have gone out without it (the fast path got there first), so an
   * event the socket hasn't had is delivered even when the revision hasn't
   * moved. The client accepts a snapshot at the same revision.
   */
  deliver(eventRevision: number): Promise<void> {
    return this.requestRound(
      (sent) => (sent?.eventRevision ?? -1) >= eventRevision,
    );
  }

  private requestRound(
    isCurrent: (sent: Sent | undefined) => boolean,
  ): Promise<void> {
    const sockets = this.ports.sockets();
    if (sockets.every((socket) => isCurrent(this.sent.get(socket)))) {
      return Promise.resolve();
    }
    if (this.queuedRound !== undefined) {
      return this.queuedRound;
    }
    const round = this.enqueue(async () => {
      this.queuedRound = undefined;
      await this.round();
    });
    this.queuedRound = round;
    return round;
  }

  /** A socket asked for a snapshot. It gets one now, if D1 says it may. */
  hello(socket: LiveSocket): Promise<void> {
    return this.enqueue(async () => {
      if (!(await this.unblocked())) {
        return;
      }
      const projection = await this.ports.read();
      if (
        projection === undefined ||
        !mayReceive(projection, socket.userId, this.ports.store)
      ) {
        socket.close(LIVE_CLOSE.forbidden, "no access");
        return;
      }
      this.send([socket], projection);
    });
  }

  /**
   * May this person open a connection? Asked at the upgrade, behind any
   * revocation in progress, so a reconnect that races one waits for it.
   */
  admit(userId: string): Promise<boolean> {
    return this.enqueue(async () => {
      if (!(await this.unblocked())) {
        return false;
      }
      const projection = await this.ports.read();
      return (
        projection !== undefined &&
        mayReceive(projection, userId, this.ports.store)
      );
    });
  }

  /**
   * Withdraws `userId`'s access in the order that keeps everyone else
   * correct. `commit` is the D1 removal. See the file comment for the steps.
   */
  revoke(
    userId: string,
    commit: () => Promise<RevocationResult>,
  ): Promise<void> {
    return this.enqueue(async () => {
      const { store } = this.ports;
      store.markInProgress(userId);
      let result: RevocationResult;
      try {
        result = await commit();
      } catch (error) {
        // The outcome is unknown. Leave the mark and ask D1 what happened.
        await this.settleMarks().catch(() => undefined);
        throw error;
      }
      if (result.removed) {
        this.finish(userId, result.membersRevision);
      }
      store.clearInProgress(userId);
      if (result.removed) {
        // Delivery resumes by rereading D1, so survivors get the removal's own
        // revision and anything queued behind this task, and the person gets nothing.
        void this.enqueue(() => this.round()).catch(() => undefined);
      }
    });
  }

  /** One delivery round: reread D1, then send each current member the newest revision it hasn't had. */
  private async round(): Promise<void> {
    if (!(await this.unblocked())) {
      return;
    }
    const projection = await this.ports.read();
    if (projection === undefined) {
      for (const socket of this.ports.sockets()) {
        socket.close(LIVE_CLOSE.gone, "notebook gone");
      }
      return;
    }
    const fresh = this.ports.sockets().filter((socket) => {
      const sent = this.sent.get(socket);
      return (
        (sent?.revision ?? -1) < projection.revision ||
        (sent?.eventRevision ?? -1) < eventRevisionOf(projection)
      );
    });
    this.send(fresh, projection);
    // A socket that is up to date still has to be a member to stay connected.
    for (const socket of this.ports.sockets()) {
      if (!mayReceive(projection, socket.userId, this.ports.store)) {
        socket.close(LIVE_CLOSE.forbidden, "no access");
      }
    }
  }

  private send(sockets: readonly LiveSocket[], projection: Projection): void {
    let frame: string | undefined;
    for (const socket of sockets) {
      if (!mayReceive(projection, socket.userId, this.ports.store)) {
        socket.close(LIVE_CLOSE.forbidden, "no access");
        continue;
      }
      frame ??= encodeLiveSnapshotFrame(liveNotebook, projection.revision, {
        notebookId: projection.notebookId,
        revision: projection.revision,
        notes: projection.notes,
        lastEvent: projection.lastEvent,
      });
      try {
        socket.send(frame);
        this.sent.set(socket, {
          revision: projection.revision,
          eventRevision: eventRevisionOf(projection),
        });
      } catch {
        // A socket that cannot be written to is gone; its close event cleans up.
      }
    }
  }

  /** True once no revocation is in progress, finishing or rolling back any that were cut short. */
  private async unblocked(): Promise<boolean> {
    if (this.ports.store.inProgress().length > 0) {
      await this.settleMarks();
    }
    return this.ports.store.inProgress().length === 0;
  }

  /**
   * For each revocation marked in progress, ask D1 whether the person is
   * still a member. If not, the removal committed: finish it. If they are,
   * the commit never happened: roll the mark back.
   */
  private async settleMarks(): Promise<void> {
    const { store } = this.ports;
    const marked = store.inProgress();
    if (marked.length === 0) {
      return;
    }
    const projection = await this.ports.read();
    for (const userId of marked) {
      if (projection === undefined || !projection.memberIds.has(userId)) {
        this.finish(userId, projection?.membersRevision ?? 0);
      }
      store.clearInProgress(userId);
    }
  }

  /** Records that this person is out, then closes their sockets. */
  private finish(userId: string, membersRevision: number): void {
    this.ports.store.recordRevoked(userId, membersRevision);
    for (const socket of this.ports.sockets()) {
      if (socket.userId === userId) {
        socket.close(LIVE_CLOSE.forbidden, "access revoked");
      }
    }
  }
}
