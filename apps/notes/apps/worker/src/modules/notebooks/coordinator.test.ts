import { parseLiveServerFrame } from "@keel/live/wire";
import { liveNotebook } from "@keel-notes/contracts/notebooks";
import type { PublicNoteEvent } from "@keel-notes/contracts/notes";
import { describe, expect, it } from "vitest";

import {
  type CoordinatorStore,
  type LiveSocket,
  mayReceive,
  NotebookCoordinator,
  type Projection,
  type RevocationResult,
} from "./coordinator.ts";

/** A promise a test settles by hand, to decide when a step of the code under test finishes. */
function deferred<T = void>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
} {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

/** Lets every queued microtask run, so an awaiting step can reach its next gate. */
async function turn(): Promise<void> {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
  }
  await new Promise((done) => setTimeout(done, 0));
}

class FakeSocket implements LiveSocket {
  readonly frames: {
    revision: number;
    titles: string[];
    eventId: string | null;
  }[] = [];
  closed: { code: number; reason: string } | undefined;

  constructor(readonly userId: string) {}

  send(text: string): void {
    if (this.closed) {
      throw new Error("send on a closed socket");
    }
    const frame = parseLiveServerFrame(text);
    if (frame?.type !== "snapshot") {
      throw new Error("not a snapshot");
    }
    const data = liveNotebook.parse(frame.data);
    expect(data.revision).toBe(frame.revision);
    this.frames.push({
      revision: frame.revision,
      titles: data.notes.items.map((item) => item.title),
      eventId: data.lastEvent?.id ?? null,
    });
  }

  close(code: number, reason: string): void {
    this.closed ??= { code, reason };
  }

  get last():
    | { revision: number; titles: string[]; eventId: string | null }
    | undefined {
    return this.frames.at(-1);
  }
}

/** What D1 holds for one notebook, as far as the coordinator reads it. */
class World {
  revision = 0;
  membersRevision = 0;
  members = new Set<string>();
  titles: string[] = [];
  lastEvent: PublicNoteEvent | null = null;
  reads = 0;
  /** When set, a read waits for it, after taking its picture of D1 or before, as `readsAfterGate` says. */
  readGate: Promise<void> | undefined;

  edit(title: string): void {
    this.titles.unshift(title);
    this.revision += 1;
  }

  remove(userId: string): number {
    this.members.delete(userId);
    this.revision += 1;
    this.membersRevision += 1;
    return this.membersRevision;
  }

  add(userId: string): void {
    this.members.add(userId);
    this.revision += 1;
    this.membersRevision += 1;
  }

  async read(): Promise<Projection> {
    this.reads += 1;
    // The picture is taken first, then the read "travels back", which is when
    // a commit can land between D1 answering and the coordinator acting on it.
    const picture: Projection = {
      notebookId: "nb",
      revision: this.revision,
      membersRevision: this.membersRevision,
      memberIds: new Set(this.members),
      notes: {
        items: this.titles.map((title, index) => ({
          id: `n${index}`,
          title,
          archived: false,
          updatedAt: "2026-12-01T10:00:00.000Z",
          revision: 1,
        })),
        nextCursor: null,
      },
      lastEvent: this.lastEvent,
    };
    await this.readGate;
    return picture;
  }
}

class MemoryStore implements CoordinatorStore {
  readonly marks = new Set<string>();
  readonly revoked = new Map<string, number>();
  inProgress = (): readonly string[] => [...this.marks];
  markInProgress = (userId: string): void => {
    this.marks.add(userId);
  };
  clearInProgress = (userId: string): void => {
    this.marks.delete(userId);
  };
  recordRevoked = (userId: string, membersRevision: number): void => {
    this.revoked.set(userId, membersRevision);
  };
  revokedAt = (userId: string): number | undefined => this.revoked.get(userId);
}

function setup() {
  const world = new World();
  world.members = new Set(["owner", "mel", "xena"]);
  world.titles = ["Shopping"];
  world.revision = 5;
  world.membersRevision = 2;
  const store = new MemoryStore();
  const sockets: FakeSocket[] = [];
  const coordinator = new NotebookCoordinator({
    store,
    read: () => world.read(),
    sockets: () => sockets.filter((socket) => !socket.closed),
  });
  const connect = (userId: string): FakeSocket => {
    const socket = new FakeSocket(userId);
    sockets.push(socket);
    return socket;
  };
  return { world, store, coordinator, sockets, connect };
}

/** The commit a removal makes: D1 changes, and it reports the new members revision. */
const removal =
  (world: World, userId: string) => async (): Promise<RevocationResult> => ({
    removed: true,
    membersRevision: world.remove(userId),
  });

describe("delivering a change", () => {
  it("sends each member the new revision once, and answers a refresh with the current one", async () => {
    const { world, coordinator, connect } = setup();
    const mel = connect("mel");
    await coordinator.hello(mel);
    expect(mel.last).toEqual({
      revision: 5,
      titles: ["Shopping"],
      eventId: null,
    });

    world.edit("Errands");
    await coordinator.notify(6);
    expect(mel.last).toEqual({
      revision: 6,
      titles: ["Errands", "Shopping"],
      eventId: null,
    });

    // A duplicate notification for a revision everyone has costs no read at all.
    const reads = world.reads;
    await coordinator.notify(6);
    expect(world.reads).toBe(reads);
    expect(mel.frames).toHaveLength(2);

    // A refresh is an explicit request, so it is answered even at the same revision.
    await coordinator.hello(mel);
    expect(mel.frames).toHaveLength(3);
  });

  it("reads the member set with the projection and sends only to members", async () => {
    const { world, coordinator, connect } = setup();
    const stranger = connect("stranger");
    await coordinator.hello(stranger);
    expect(stranger.frames).toEqual([]);
    expect(stranger.closed?.code).toBe(4003);

    const mel = connect("mel");
    world.edit("Errands");
    await coordinator.notify(6);
    expect(mel.last?.revision).toBe(6);
  });

  it("closes a socket whose owner has stopped being a member, even one that is up to date", async () => {
    const { world, coordinator, connect } = setup();
    const xena = connect("xena");
    await coordinator.hello(xena);
    // Removed without going through the coordinator: the next round still notices.
    world.remove("xena");
    await coordinator.notify(6);
    expect(xena.closed?.code).toBe(4003);
    expect(xena.frames).toHaveLength(1);
  });
});

describe("revoking a member while changes arrive", () => {
  it("queues a notification behind the revocation, so the survivor sees the later edit and the removed member sees nothing", async () => {
    const { world, store, coordinator, connect } = setup();
    const mel = connect("mel");
    const xena = connect("xena");
    await coordinator.hello(mel);
    await coordinator.hello(xena);

    // A change commits and its notification is still being delivered: the
    // round has asked D1 but not heard back.
    const releaseRead = deferred();
    world.readGate = releaseRead.promise;
    world.edit("Edit before");
    const first = coordinator.notify(6);
    await turn();

    // The owner removes Xena now. Her removal waits behind that round.
    const commitGate = deferred();
    const revocation = coordinator.revoke("xena", async () => {
      await commitGate.promise;
      return removal(world, "xena")();
    });
    releaseRead.resolve();
    world.readGate = undefined;
    await first;
    await turn();

    // The round that was already reading delivered to both, as D1 listed both.
    expect(mel.last?.revision).toBe(6);
    expect(xena.last?.revision).toBe(6);
    // The revocation has started: it is persisted, and the commit is in flight.
    expect(store.inProgress()).toEqual(["xena"]);
    const xenaFramesAtRevocation = xena.frames.length;
    const melFramesAtRevocation = mel.frames.length;

    // While the commit is in flight the owner edits again and a notification
    // arrives. It must not be delivered yet: delivery is blocked.
    world.edit("Edit during");
    const during = coordinator.notify(7);
    await turn();
    expect(mel.frames).toHaveLength(melFramesAtRevocation);
    expect(xena.frames).toHaveLength(xenaFramesAtRevocation);

    // The commit lands and delivery resumes.
    commitGate.resolve();
    await revocation;
    await during;
    await turn();

    expect(store.inProgress()).toEqual([]);
    expect(xena.closed?.code).toBe(4003);
    expect(xena.frames).toHaveLength(xenaFramesAtRevocation);
    expect(store.revokedAt("xena")).toBe(world.membersRevision);
    // The survivor got the later edit, at a revision that includes the removal.
    expect(mel.last?.titles).toEqual([
      "Edit during",
      "Edit before",
      "Shopping",
    ]);
    expect(mel.last?.revision).toBe(world.revision);

    // And the next edit still reaches her.
    world.edit("Edit after");
    await coordinator.notify(world.revision);
    expect(mel.last?.titles[0]).toBe("Edit after");
    expect(xena.frames).toHaveLength(xenaFramesAtRevocation);
  });

  it("refuses the removed member's reconnect, with and without a frame", async () => {
    const { world, coordinator, connect } = setup();
    const xena = connect("xena");
    await coordinator.hello(xena);
    await coordinator.revoke("xena", removal(world, "xena"));

    expect(await coordinator.admit("xena")).toBe(false);
    const again = connect("xena");
    await coordinator.hello(again);
    expect(again.frames).toEqual([]);
    expect(again.closed?.code).toBe(4003);
    expect(await coordinator.admit("mel")).toBe(true);
  });

  it("makes a reconnect that races the revocation wait for it", async () => {
    const { world, coordinator, connect } = setup();
    const commitGate = deferred();
    const revocation = coordinator.revoke("xena", async () => {
      await commitGate.promise;
      return removal(world, "xena")();
    });
    await turn();
    let admitted: boolean | undefined;
    const admission = coordinator.admit("xena").then((answer) => {
      admitted = answer;
    });
    await turn();
    // D1 still lists her, but the coordinator has not answered yet.
    expect(admitted).toBeUndefined();
    commitGate.resolve();
    await revocation;
    await admission;
    expect(admitted).toBe(false);
    expect(connect("xena").frames).toEqual([]);
  });

  it("does not close anyone when the removal is refused, and keeps delivering", async () => {
    const { store, coordinator, connect } = setup();
    const xena = connect("xena");
    const mel = connect("mel");
    await coordinator.hello(xena);
    await coordinator.revoke("xena", () =>
      Promise.resolve({ removed: false } as const),
    );
    expect(xena.closed).toBeUndefined();
    expect(store.inProgress()).toEqual([]);
    expect(store.revokedAt("xena")).toBeUndefined();
    await coordinator.hello(mel);
    expect(mel.frames).toHaveLength(1);
  });

  it("lets a person who is added again back in, because the members revision moved past their removal", async () => {
    const { world, store, coordinator, connect } = setup();
    await coordinator.revoke("xena", removal(world, "xena"));
    const removedAt = store.revokedAt("xena") ?? -1;
    world.add("xena");
    expect(world.membersRevision).toBeGreaterThan(removedAt);
    expect(await coordinator.admit("xena")).toBe(true);
    const xena = connect("xena");
    await coordinator.hello(xena);
    expect(xena.frames).toHaveLength(1);
  });

  it("never grants from what it remembers: a recorded removal can only refuse", () => {
    const store = new MemoryStore();
    const projection: Projection = {
      notebookId: "nb",
      revision: 9,
      membersRevision: 4,
      memberIds: new Set(["mel"]),
      notes: { items: [], nextCursor: null },
      lastEvent: null,
    };
    // Nobody is granted because the store says nothing about them.
    expect(mayReceive(projection, "xena", store)).toBe(false);
    expect(mayReceive(projection, "mel", store)).toBe(true);
    // A member whose removal is newer than D1's own members revision is refused.
    store.recordRevoked("mel", 4);
    expect(mayReceive(projection, "mel", store)).toBe(false);
    store.recordRevoked("mel", 3);
    expect(mayReceive(projection, "mel", store)).toBe(true);
  });
});

describe("a revocation that is cut short", () => {
  it("is finished after a restart when D1 shows the removal committed", async () => {
    const { world, store, connect } = setup();
    const before = new NotebookCoordinator({
      store,
      read: () => world.read(),
      sockets: () => [],
    });
    // The first object commits the removal in D1, then is evicted before it
    // can close a socket, record the revocation or clear the mark.
    const commit = async (): Promise<RevocationResult> => {
      world.remove("xena");
      return new Promise<RevocationResult>(() => undefined);
    };
    void before.revoke("xena", commit);
    await turn();
    expect(store.inProgress()).toEqual(["xena"]);
    expect(store.revokedAt("xena")).toBeUndefined();

    // A new object starts over the same store. Hibernated sockets are still
    // attached to it: Xena's, and Mel's.
    const xena = connect("xena");
    const mel = connect("mel");
    const after = new NotebookCoordinator({
      store,
      read: () => world.read(),
      sockets: () => [xena, mel].filter((socket) => !socket.closed),
    });
    await after.recover();

    expect(xena.closed?.code).toBe(4003);
    expect(store.revokedAt("xena")).toBe(world.membersRevision);
    expect(store.inProgress()).toEqual([]);

    world.edit("After restart");
    await after.notify(world.revision);
    expect(mel.last?.titles[0]).toBe("After restart");
    expect(xena.frames).toEqual([]);
    expect(await after.admit("xena")).toBe(false);
  });

  it("is rolled back after a restart when D1 shows the removal never committed", async () => {
    const { world, store, connect } = setup();
    const before = new NotebookCoordinator({
      store,
      read: () => world.read(),
      sockets: () => [],
    });
    void before.revoke(
      "xena",
      () => new Promise<RevocationResult>(() => undefined),
    );
    await turn();
    expect(store.inProgress()).toEqual(["xena"]);

    const xena = connect("xena");
    const after = new NotebookCoordinator({
      store,
      read: () => world.read(),
      sockets: () => [xena],
    });
    await after.recover();
    expect(xena.closed).toBeUndefined();
    expect(store.inProgress()).toEqual([]);
    expect(store.revokedAt("xena")).toBeUndefined();

    await after.hello(xena);
    expect(xena.frames).toHaveLength(1);
  });

  it("blocks delivery until the mark is settled, and settles it from D1 at the next round", async () => {
    const { world, store, coordinator, connect } = setup();
    store.markInProgress("xena");
    const xena = connect("xena");
    const mel = connect("mel");
    world.remove("xena");
    world.edit("Later");
    await coordinator.notify(world.revision);
    expect(store.inProgress()).toEqual([]);
    expect(xena.closed?.code).toBe(4003);
    expect(mel.last?.titles[0]).toBe("Later");
  });

  it("learns the outcome from D1 when the commit fails after it may have landed", async () => {
    const { world, store, coordinator, connect } = setup();
    const xena = connect("xena");
    const mel = connect("mel");
    await expect(
      coordinator.revoke("xena", async () => {
        world.remove("xena");
        throw new Error("D1 dropped the reply");
      }),
    ).rejects.toThrow("D1 dropped the reply");
    expect(xena.closed?.code).toBe(4003);
    expect(store.revokedAt("xena")).toBe(world.membersRevision);
    expect(store.inProgress()).toEqual([]);
    await coordinator.hello(mel);
    expect(mel.frames).toHaveLength(1);
  });
});

const eventAt = (revision: number): PublicNoteEvent => ({
  specversion: "1.0",
  source: "urn:keel:notes",
  id: `00000000-0000-4000-8000-${String(revision).padStart(12, "0")}`,
  type: "dev.keel.notes.renamed.v1",
  subject: "n0",
  time: "2026-12-01T10:00:00.000Z",
  datacontenttype: "application/json",
  data: { notebookId: "nb", notebookRevision: revision, title: "Errands" },
});

describe("delivering a public event", () => {
  it("sends the event even when the fast path already sent the same revision without it", async () => {
    const { world, coordinator, connect } = setup();
    const mel = connect("mel");
    await coordinator.hello(mel);

    // The commit is announced the fast way first: the revision moves, no event yet.
    world.edit("Errands");
    await coordinator.notify(6);
    expect(mel.last).toEqual({
      revision: 6,
      titles: ["Errands", "Shopping"],
      eventId: null,
    });

    // The queue consumer then hands the object the event for that revision.
    world.lastEvent = eventAt(6);
    await coordinator.deliver(6);
    expect(mel.frames).toHaveLength(3);
    expect(mel.last).toEqual({
      revision: 6,
      titles: ["Errands", "Shopping"],
      eventId: eventAt(6).id,
    });

    // Handing it over again is a duplicate: nothing is read and nothing is sent.
    const reads = world.reads;
    await coordinator.deliver(6);
    expect(world.reads).toBe(reads);
    expect(mel.frames).toHaveLength(3);
  });

  it("is the only path needed when the fast path never ran", async () => {
    const { world, coordinator, connect } = setup();
    const mel = connect("mel");
    await coordinator.hello(mel);

    world.edit("Errands");
    world.lastEvent = eventAt(6);
    await coordinator.deliver(6);
    expect(mel.last?.revision).toBe(6);
    expect(mel.last?.eventId).toBe(eventAt(6).id);
  });

  it("never sends the event to a person who is no longer a member, and still sends it to the others", async () => {
    const { world, coordinator, connect } = setup();
    const xena = connect("xena");
    const mel = connect("mel");
    await coordinator.hello(xena);
    await coordinator.hello(mel);
    const xenaFrames = xena.frames.length;

    await coordinator.revoke("xena", removal(world, "xena"));
    world.edit("After the removal");
    world.lastEvent = eventAt(world.revision);
    await coordinator.deliver(world.revision);

    expect(xena.frames).toHaveLength(xenaFrames);
    expect(xena.closed?.code).toBe(4003);
    expect(mel.last?.eventId).toBe(eventAt(world.revision).id);
  });
});
