/**
 * The server's side of a live resource, for a Worker or Durable Object.
 *
 * A publisher does three things: it reads what the client sent, it encodes a
 * snapshot of the resource, and it encodes an error. This module does each
 * with the shared wire schemas, so a publisher cannot send a frame the client
 * would reject. It uses no Node APIs and imports only `zod` and `./wire.ts`.
 *
 * ```ts
 * webSocketMessage(socket, message) {
 *   if (parseLiveClientFrame(message)?.type !== "more") return;
 *   socket.send(encodeLiveSnapshotFrame(noteListSchema, this.revision, this.read()));
 * }
 * ```
 */
import type { z } from "zod";

import {
  LIVE_MAX_SERVER_FRAME_BYTES,
  liveSnapshotFrame,
  readLiveFrameText,
} from "./wire.ts";

export {
  encodeLiveError,
  LIVE_CLOSE,
  LIVE_MAX_CLIENT_FRAME_BYTES,
  LIVE_MAX_SERVER_FRAME_BYTES,
  LIVE_REFRESH_CURSOR,
  type LiveClientFrame,
  type LiveErrorFrame,
  type LiveFrameInput,
  type LiveServerFrame,
  type LiveSnapshotFrame,
  parseLiveClientFrame,
} from "./wire.ts";

/**
 * The text of a snapshot frame. `data` is checked against the feature's
 * `schema` first, so a record that doesn't match, or that carries a field
 * the schema doesn't know, never reaches the socket: the frame holds the
 * schema's parsed output, which for a strict schema is exactly the declared
 * fields. Throws a `ZodError` if `data` doesn't match, and an error if the
 * frame is larger than the client will accept.
 *
 * The data type is inferred from `schema`. Use a schema without transforms,
 * since the client applies the same schema to what it receives.
 */
export function encodeLiveSnapshotFrame<Schema extends z.ZodType>(
  schema: Schema,
  revision: number,
  data: z.input<Schema>,
): string {
  const frame = liveSnapshotFrame.parse({
    type: "snapshot",
    revision,
    data: schema.parse(data),
  });
  const text = JSON.stringify(frame);
  if (readLiveFrameText(text, LIVE_MAX_SERVER_FRAME_BYTES) === undefined) {
    throw new Error(
      `LIVE_SNAPSHOT_TOO_LARGE: a snapshot frame may not exceed ${LIVE_MAX_SERVER_FRAME_BYTES} bytes.`,
    );
  }
  return text;
}
