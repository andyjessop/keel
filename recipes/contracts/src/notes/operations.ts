import { z } from "zod";
import { commandId, eventId, noteId, noteTitle, revision, snapshot } from "./model.ts";

export const getInput = z.strictObject({ noteId });
export const renameInput = z.strictObject({ noteId, commandId, expectedRevision: revision, title: noteTitle });
export const receipt = z.strictObject({ commandId, eventId, revision });
export const refusalCode = z.enum(["forbidden", "not_found", "revision_conflict", "note_archived", "command_id_reused"]);
export const readRefusal = z.strictObject({ code: refusalCode.extract(["forbidden", "not_found"]) });
export const writeRefusal = z.strictObject({ code: refusalCode });
export const readOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), snapshot }),
  z.strictObject({ ok: z.literal(false), refusal: readRefusal }),
]);
export const renameOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), receipt }),
  z.strictObject({ ok: z.literal(false), refusal: writeRefusal }),
]);
export type RenameInput = z.infer<typeof renameInput>;
export type RenameOutcome = z.infer<typeof renameOutcome>;
