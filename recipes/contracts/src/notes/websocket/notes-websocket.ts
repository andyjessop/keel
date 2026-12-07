import { z } from "zod";
import { commandId, noteId, revision, snapshot } from "../model.ts";
import { receipt, renameInput, writeRefusal, readRefusal } from "../operations.ts";
import { publicNoteEvent } from "../events/note-events.ts";

// An optional duplex protocol, negotiated on upgrade. One note per socket.
// Authenticate the upgrade; match every message subject to the authorised URL.
export const notesSocket = {
  path: "/api/notes/{noteId}/socket",
  subprotocol: "keel.notes.v1",
  pathParams: z.strictObject({ noteId }),
  maxTextFrameBytes: 16_384,
} as const;

export const clientMessage = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("subscribe"), noteId, after: revision.optional() }),
  z.strictObject({ kind: z.literal("resync"), noteId }),
  z.strictObject({ kind: z.literal("command.rename"), command: renameInput }),
  z.strictObject({ kind: z.literal("presence.typing"), active: z.boolean() }),
  z.strictObject({ kind: z.literal("unsubscribe") }),
]);

export const serverMessage = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("subscribed"), noteId }),
  z.strictObject({ kind: z.literal("snapshot"), snapshot }),
  z.strictObject({ kind: z.literal("event"), event: publicNoteEvent }),
  z.strictObject({ kind: z.literal("command.committed"), receipt }),
  z.strictObject({ kind: z.literal("command.refused"), commandId, refusal: writeRefusal }),
  z.strictObject({ kind: z.literal("access.refused"), refusal: readRefusal }),
  z.strictObject({ kind: z.literal("resync.required"), noteId, currentRevision: revision }),
  z.strictObject({ kind: z.literal("presence.typing"), memberId: z.string().min(1).max(128), active: z.boolean() }),
  z.strictObject({ kind: z.literal("unsubscribed") }),
]);

export type ClientMessage = z.infer<typeof clientMessage>;
export type ServerMessage = z.infer<typeof serverMessage>;
