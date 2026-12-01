/**
 * The live wire format, shared by Keel clients and the servers they talk to.
 *
 * A live resource is a WebSocket at a path such as `/v1/live/notes`. When the
 * socket opens, the client sends a `more` frame with the refresh cursor, and
 * the server answers with a full `snapshot` of the resource. The server sends
 * a new snapshot, with a higher revision, whenever the resource changes, and
 * may send an `error` frame with a public code. Clients ignore any snapshot
 * older than the last one they saw.
 *
 * The frames are defined once, as Zod schemas, and split by direction: the
 * client sends only `more`, the server sends only `snapshot` and `error`.
 * Every receiver checks a byte limit before it decodes the text, then parses
 * only the direction it receives, so a frame sent the wrong way, or with an
 * extra field, is rejected before anything acts on it.
 *
 * This module imports only `zod`, so it runs in a browser, in Node, and in a
 * Cloudflare Worker or Durable Object.
 */
import { z } from "zod";

export const LIVE_REFRESH_CURSOR = "*";

/** Close codes that end a live resource for good. Any other close is a drop, and the client reconnects. */
export const LIVE_CLOSE = {
  unauthenticated: 4001,
  forbidden: 4003,
  gone: 4004,
} as const;

/** The largest frame a server accepts from a client, in bytes. A `more` frame is a few dozen. */
export const LIVE_MAX_CLIENT_FRAME_BYTES = 1024;

/** The largest frame a client accepts from a server, in bytes. */
export const LIVE_MAX_SERVER_FRAME_BYTES = 4 * 1024 * 1024;

/** Client to server: ask for the current snapshot. The cursor is always `*`. */
export const liveMoreFrame = z.strictObject({
  type: z.literal("more"),
  cursor: z.literal(LIVE_REFRESH_CURSOR),
});

/** Server to client: the whole resource at one revision. The feature's own schema checks `data`. */
export const liveSnapshotFrame = z.strictObject({
  type: z.literal("snapshot"),
  revision: z.int().nonnegative(),
  data: z.json(),
});

/** Server to client: something went wrong. `code` is public, never an internal error. */
export const liveErrorFrame = z.strictObject({
  type: z.literal("error"),
  code: z.string().min(1),
  detail: z.string().optional(),
});

/** Everything a client may send. */
export const liveClientFrame = liveMoreFrame;

/** Everything a server may send. */
export const liveServerFrame = z.discriminatedUnion("type", [
  liveSnapshotFrame,
  liveErrorFrame,
]);

export type LiveMoreFrame = z.output<typeof liveMoreFrame>;
export type LiveSnapshotFrame = z.output<typeof liveSnapshotFrame>;
export type LiveErrorFrame = z.output<typeof liveErrorFrame>;
export type LiveClientFrame = z.output<typeof liveClientFrame>;
export type LiveServerFrame = z.output<typeof liveServerFrame>;

/** What a WebSocket may hand a receiver: text, or the bytes of a frame. */
export type LiveFrameInput = string | ArrayBuffer | ArrayBufferView;

/** The number of bytes `text` takes in UTF-8, counted without allocating, stopping once it passes `limit`. */
function utf8ByteLength(text: string, limit: number): number {
  let bytes = 0;
  for (let index = 0; index < text.length && bytes <= limit; index += 1) {
    const unit = text.charCodeAt(index);
    if (unit < 0x80) {
      bytes += 1;
    } else if (unit < 0x800) {
      bytes += 2;
    } else if (
      unit >= 0xd800 &&
      unit <= 0xdbff &&
      index + 1 < text.length &&
      (text.charCodeAt(index + 1) & 0xfc00) === 0xdc00
    ) {
      bytes += 4;
      index += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Turns what a socket delivered into text, or returns undefined if it is
 * larger than `maxBytes` or isn't valid UTF-8. The size is checked first, so
 * an oversized frame is never decoded or parsed.
 */
export function readLiveFrameText(
  input: unknown,
  maxBytes: number,
): string | undefined {
  if (typeof input === "string") {
    return input.length <= maxBytes &&
      utf8ByteLength(input, maxBytes) <= maxBytes
      ? input
      : undefined;
  }
  const bytes =
    input instanceof ArrayBuffer
      ? new Uint8Array(input)
      : ArrayBuffer.isView(input)
        ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
        : undefined;
  if (bytes === undefined || bytes.byteLength > maxBytes) {
    return undefined;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/**
 * Checks the size, decodes the text, parses the JSON and validates it
 * against `schema`. Returns the frame, or undefined if any step fails.
 */
export function parseLiveFrame<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
  maxBytes: number,
): z.output<Schema> | undefined {
  const text = readLiveFrameText(input, maxBytes);
  if (text === undefined) {
    return undefined;
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/** For a server reading a frame from a client. Only `more` is valid. */
export function parseLiveClientFrame(
  input: unknown,
  maxBytes = LIVE_MAX_CLIENT_FRAME_BYTES,
): LiveClientFrame | undefined {
  return parseLiveFrame(liveClientFrame, input, maxBytes);
}

/** For a client reading a frame from a server. Only `snapshot` and `error` are valid. */
export function parseLiveServerFrame(
  input: unknown,
  maxBytes = LIVE_MAX_SERVER_FRAME_BYTES,
): LiveServerFrame | undefined {
  return parseLiveFrame(liveServerFrame, input, maxBytes);
}

/** The text of the frame a client sends when it opens or refreshes. */
export function encodeLiveMore(): string {
  return JSON.stringify(
    liveMoreFrame.parse({ type: "more", cursor: LIVE_REFRESH_CURSOR }),
  );
}

/**
 * The text of an error frame. Throws if `code` is empty. Pass only a public
 * code and a message that is safe to show.
 */
export function encodeLiveError(code: string, detail?: string): string {
  return JSON.stringify(
    liveErrorFrame.parse({
      type: "error",
      code,
      ...(detail === undefined ? {} : { detail }),
    }),
  );
}

/**
 * @deprecated Checks the envelope but not `data` against a feature schema.
 * Servers should use `encodeLiveSnapshotFrame` from `@keel/live/server`.
 */
export function encodeLiveSnapshot(revision: number, data: unknown): string {
  return JSON.stringify(
    liveSnapshotFrame.parse({ type: "snapshot", revision, data }),
  );
}

/**
 * @deprecated Parses a frame in either direction. Use `parseLiveClientFrame`
 * or `parseLiveServerFrame`, which accept only the frames their receiver
 * should ever see.
 */
export function parseLiveWireFrame(
  text: string,
): LiveClientFrame | LiveServerFrame | undefined {
  return (
    parseLiveClientFrame(text, LIVE_MAX_SERVER_FRAME_BYTES) ??
    parseLiveServerFrame(text)
  );
}
