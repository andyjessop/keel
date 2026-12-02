/**
 * The browser WebSocket client for live resources, and the fake that tests
 * use in its place. Both implement `LiveClient`, and both read server frames
 * through the same code, so the fake enforces the same wire rules as the
 * real socket.
 */
import { encodeLiveMore, LIVE_CLOSE, parseLiveServerFrame } from "./wire.ts";

export interface LiveSnapshot {
  readonly revision: number;
  readonly data: unknown;
}

export interface LiveClose {
  readonly code: number;
  readonly reason: string;
}

/** One open live connection. */
export interface LiveHandle {
  /**
   * Resolves with the first snapshot the feature accepts, rejects with
   * `LiveClosedError` if the socket closes first, or with
   * `LiveInvalidSnapshotError` if the first snapshot to arrive is refused.
   */
  readonly first: Promise<LiveSnapshot>;
  /** Resolves when the socket closes, for any reason. */
  readonly closed: Promise<LiveClose>;
  readonly open: boolean;
  /** Calls `listener` with each newer snapshot, starting with the latest one already received. */
  subscribe(listener: (snapshot: LiveSnapshot) => void): () => void;
  close(): void;
}

/**
 * Says whether a snapshot's data is acceptable to the feature, normally by
 * checking it against the feature's Zod schema. A snapshot it refuses is
 * dropped without becoming the latest one.
 */
export type LiveAccepts = (data: unknown) => boolean;

export interface LiveClient {
  connect(path: string, origin: string, accepts?: LiveAccepts): LiveHandle;
}

/** Thrown through `first` when a socket closes before its first snapshot. */
export class LiveClosedError extends Error {
  readonly code: number;

  constructor(code: number) {
    super(`LIVE_SOCKET_CLOSED:${code}`);
    this.code = code;
  }
}

/** Thrown through `first` when the first snapshot to arrive is refused by the feature's schema. */
export class LiveInvalidSnapshotError extends Error {
  constructor() {
    super("LIVE_INVALID_SNAPSHOT");
  }
}

/** The HTTP status a close code stands for, or null for a drop that should reconnect. */
export function liveCloseStatus(code: number): 401 | 403 | 404 | null {
  if (code === LIVE_CLOSE.unauthenticated) {
    return 401;
  }
  if (code === LIVE_CLOSE.forbidden) {
    return 403;
  }
  if (code === LIVE_CLOSE.gone) {
    return 404;
  }
  return null;
}

/** Builds a handle around callbacks; shared by the real and fake clients. */
function createHandle(
  close: () => void,
  accepts: LiveAccepts = () => true,
): {
  handle: LiveHandle;
  /** Reads one frame from the server, as the socket delivered it. */
  receive(input: unknown): void;
  closedWith(code: number, reason: string): void;
} {
  const listeners = new Set<(snapshot: LiveSnapshot) => void>();
  let latest: LiveSnapshot | undefined;
  let isOpen = true;
  let resolveFirst: (snapshot: LiveSnapshot) => void = () => undefined;
  let rejectFirst: (error: Error) => void = () => undefined;
  let resolveClosed: (close: LiveClose) => void = () => undefined;
  const first = new Promise<LiveSnapshot>((resolve, reject) => {
    resolveFirst = resolve;
    rejectFirst = reject;
  });
  // A caller may never await `first`; don't let a rejection go unhandled.
  first.catch(() => undefined);
  const closed = new Promise<LiveClose>((resolve) => {
    resolveClosed = resolve;
  });
  return {
    handle: {
      first,
      closed,
      get open() {
        return isOpen;
      },
      subscribe(listener) {
        if (latest !== undefined) {
          listener(latest);
        }
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      close() {
        if (isOpen) {
          close();
        }
      },
    },
    receive(input) {
      // Parse only what a server may send. Anything else, including an
      // oversized frame, a frame only a client should send, or one with an
      // extra field, is dropped without touching state.
      const frame = parseLiveServerFrame(input);
      if (!isOpen || frame?.type !== "snapshot") {
        return;
      }
      if (latest !== undefined && frame.revision < latest.revision) {
        return;
      }
      if (!accepts(frame.data)) {
        if (latest === undefined) {
          rejectFirst(new LiveInvalidSnapshotError());
        }
        return;
      }
      const snapshot: LiveSnapshot = {
        revision: frame.revision,
        data: frame.data,
      };
      latest = snapshot;
      resolveFirst(snapshot);
      for (const listener of [...listeners]) {
        listener(snapshot);
      }
    },
    closedWith(code, reason) {
      if (!isOpen) {
        return;
      }
      isOpen = false;
      rejectFirst(new LiveClosedError(code));
      resolveClosed({ code, reason });
    },
  };
}

/** The browser client. Pass `globalThis.WebSocket`. */
export function createLiveClient(socket: typeof WebSocket): LiveClient {
  return {
    connect(path, origin, accepts) {
      const url = new URL(path, origin);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      const connection = new socket(url.toString());
      const parts = createHandle(() => connection.close(), accepts);
      connection.addEventListener("open", () =>
        connection.send(encodeLiveMore()),
      );
      connection.addEventListener("message", (event) =>
        parts.receive(event.data),
      );
      connection.addEventListener("close", (event) =>
        parts.closedWith(event.code, event.reason),
      );
      return parts.handle;
    },
  };
}

/** A `LiveClient` for tests, driven by `push` and `close`. */
export interface FakeLiveClient extends LiveClient {
  /**
   * Sends a snapshot to every open connection for `path`, and to later ones.
   * The frame goes through the wire format as JSON, as it would from a
   * server, so `data` must survive `JSON.stringify`. The revision is one
   * more than the last push, unless `revision` is given; a lower one is
   * ignored by clients, as a stale snapshot is.
   */
  push(path: string, data: unknown, revision?: number): void;
  /**
   * Sends `frame` to every open connection for `path` exactly as written,
   * for testing frames the client must reject: malformed JSON, a wrong
   * direction, an extra field. It is never kept for later connections.
   */
  sendRaw(path: string, frame: string): void;
  /**
   * Closes every open connection for `path` with `code`. A terminal code
   * (4001, 4003, 4004) also refuses later connections until the next `push`.
   */
  close(path: string, code: number, reason?: string): void;
  isOpen(path: string): boolean;
  closeAll(): void;
}

interface FakePath {
  revision: number;
  /** The latest snapshot frame, as text, replayed to new connections. */
  latest: string | undefined;
  refusedWith: number | null;
  connections: Set<ReturnType<typeof createHandle>>;
}

export function createFakeLiveClient(): FakeLiveClient {
  const paths = new Map<string, FakePath>();
  const entry = (path: string): FakePath => {
    let found = paths.get(path);
    if (found === undefined) {
      found = {
        revision: 0,
        latest: undefined,
        refusedWith: null,
        connections: new Set(),
      };
      paths.set(path, found);
    }
    return found;
  };
  return {
    connect(path, _origin, accepts) {
      const state = entry(path);
      const parts = createHandle(() => {
        state.connections.delete(parts);
        parts.closedWith(1000, "closed by client");
      }, accepts);
      if (state.refusedWith !== null) {
        const code = state.refusedWith;
        queueMicrotask(() => parts.closedWith(code, "refused"));
        return parts.handle;
      }
      state.connections.add(parts);
      const latest = state.latest;
      if (latest !== undefined) {
        queueMicrotask(() => parts.receive(latest));
      }
      return parts.handle;
    },
    push(path, data, revision) {
      const state = entry(path);
      const next = revision ?? state.revision + 1;
      const frame = JSON.stringify({ type: "snapshot", revision: next, data });
      state.refusedWith = null;
      if (next >= state.revision) {
        state.revision = next;
        state.latest = frame;
      }
      for (const connection of state.connections) {
        connection.receive(frame);
      }
    },
    sendRaw(path, frame) {
      for (const connection of entry(path).connections) {
        connection.receive(frame);
      }
    },
    close(path, code, reason = "closed by test") {
      const state = entry(path);
      if (liveCloseStatus(code) !== null) {
        state.refusedWith = code;
      }
      for (const connection of [...state.connections]) {
        state.connections.delete(connection);
        connection.closedWith(code, reason);
      }
    },
    isOpen(path) {
      return (paths.get(path)?.connections.size ?? 0) > 0;
    },
    closeAll() {
      for (const [path] of paths) {
        this.close(path, 1000, "closed by test");
      }
    },
  };
}
