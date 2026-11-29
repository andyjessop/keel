/**
 * The live wire format, shared by Keel clients and the servers they talk to.
 *
 * A live resource is a WebSocket at a path such as `/v1/live/notes`. When the
 * socket opens, the client sends a `more` frame with the refresh cursor, and
 * the server answers with a full `snapshot` of the resource. The server sends
 * a new snapshot, with a higher revision, whenever the resource changes.
 * Clients ignore any snapshot older than the last one they saw.
 */

export const LIVE_REFRESH_CURSOR = "*";

/** Close codes that end a live resource for good. Any other close is a drop, and the client reconnects. */
export const LIVE_CLOSE = {
  unauthenticated: 4001,
  forbidden: 4003,
  gone: 4004,
} as const;

export interface LiveSnapshotFrame {
  readonly type: "snapshot";
  readonly revision: number;
  readonly data: unknown;
}

export interface LiveErrorFrame {
  readonly type: "error";
  readonly code: string;
  readonly detail?: string;
}

export interface LiveMoreFrame {
  readonly type: "more";
  readonly cursor: string;
}

export type LiveWireFrame = LiveSnapshotFrame | LiveErrorFrame | LiveMoreFrame;

function parseFields(
  record: Record<string, unknown>,
): LiveWireFrame | undefined {
  if (record.type === "snapshot") {
    const revision = record.revision;
    return typeof revision === "number" && Number.isSafeInteger(revision)
      ? { type: "snapshot", revision, data: record.data }
      : undefined;
  }
  if (record.type === "error") {
    return typeof record.code === "string"
      ? {
          type: "error",
          code: record.code,
          ...(typeof record.detail === "string"
            ? { detail: record.detail }
            : {}),
        }
      : undefined;
  }
  if (record.type === "more") {
    return typeof record.cursor === "string"
      ? { type: "more", cursor: record.cursor }
      : undefined;
  }
  return undefined;
}

/** Parses a frame from its JSON text, or returns undefined if it isn't one. */
export function parseLiveWireFrame(text: string): LiveWireFrame | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return undefined;
  }
  return parseFields(parsed as Record<string, unknown>);
}

export function encodeLiveSnapshot(revision: number, data: unknown): string {
  return JSON.stringify({
    type: "snapshot",
    revision,
    data,
  } satisfies LiveSnapshotFrame);
}

export function encodeLiveError(code: string, detail?: string): string {
  return JSON.stringify({
    type: "error",
    code,
    ...(detail === undefined ? {} : { detail }),
  } satisfies LiveErrorFrame);
}

export function encodeLiveMore(cursor = LIVE_REFRESH_CURSOR): string {
  return JSON.stringify({ type: "more", cursor } satisfies LiveMoreFrame);
}
