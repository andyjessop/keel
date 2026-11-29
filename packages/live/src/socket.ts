/**
 * The browser WebSocket client for live resources, and the fake that tests
 * use in its place. Both implement `LiveClient`.
 */
import { encodeLiveMore, LIVE_CLOSE, parseLiveWireFrame } from "./wire.ts";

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
  /** Resolves with the first snapshot, or rejects with `LiveClosedError` if the socket closes first. */
  readonly first: Promise<LiveSnapshot>;
  /** Resolves when the socket closes, for any reason. */
  readonly closed: Promise<LiveClose>;
  readonly open: boolean;
  /** Calls `listener` with each newer snapshot, starting with the latest one already received. */
  subscribe(listener: (snapshot: LiveSnapshot) => void): () => void;
  close(): void;
}

export interface LiveClient {
  connect(path: string, origin: string): LiveHandle;
}

/** Thrown through `first` when a socket closes before its first snapshot. */
export class LiveClosedError extends Error {
  readonly code: number;

  constructor(code: number) {
    super(`LIVE_SOCKET_CLOSED:${code}`);
    this.code = code;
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
function createHandle(close: () => void): {
  handle: LiveHandle;
  deliver(snapshot: LiveSnapshot): void;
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
    deliver(snapshot) {
      if (
        !isOpen ||
        (latest !== undefined && snapshot.revision < latest.revision)
      ) {
        return;
      }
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
    connect(path, origin) {
      const url = new URL(path, origin);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      const connection = new socket(url.toString());
      const parts = createHandle(() => connection.close());
      connection.addEventListener("open", () =>
        connection.send(encodeLiveMore()),
      );
      connection.addEventListener("message", (event) => {
        const frame = parseLiveWireFrame(String(event.data));
        if (frame?.type === "snapshot") {
          parts.deliver({ revision: frame.revision, data: frame.data });
        }
      });
      connection.addEventListener("close", (event) =>
        parts.closedWith(event.code, event.reason),
      );
      return parts.handle;
    },
  };
}

/** A `LiveClient` for tests, driven by `push` and `close`. */
export interface FakeLiveClient extends LiveClient {
  /** Sends a snapshot to every open connection for `path`, and to later ones. */
  push(path: string, data: unknown): void;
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
  latest: LiveSnapshot | undefined;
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
    connect(path) {
      const state = entry(path);
      const parts = createHandle(() => {
        state.connections.delete(parts);
        parts.closedWith(1000, "closed by client");
      });
      if (state.refusedWith !== null) {
        const code = state.refusedWith;
        queueMicrotask(() => parts.closedWith(code, "refused"));
        return parts.handle;
      }
      state.connections.add(parts);
      const latest = state.latest;
      if (latest !== undefined) {
        queueMicrotask(() => parts.deliver(latest));
      }
      return parts.handle;
    },
    push(path, data) {
      const state = entry(path);
      state.revision += 1;
      state.refusedWith = null;
      state.latest = { revision: state.revision, data };
      for (const connection of state.connections) {
        connection.deliver(state.latest);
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
