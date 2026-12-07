import { z } from "zod";
import { notebookId } from "../notebooks/model.ts";
import {
  commandId,
  eventId,
  noteBody,
  noteId,
  noteListItem,
  noteTitle,
  revision,
  snapshot,
} from "./model.ts";

export const PAGE_SIZE_DEFAULT = 20;
export const PAGE_SIZE_MAX = 100;

/** An opaque position in the list. Only `listNotes` can read one. */
export const cursor = z.string().min(1).max(512);

export const getInput = z.strictObject({ noteId });
/**
 * `notebookId` names the notebook the note goes into. Left out, it means the
 * signed-in person's own personal notebook.
 */
export const createInput = z.strictObject({
  commandId,
  notebookId: notebookId.optional(),
  title: noteTitle,
  body: noteBody,
});
/** `notebookId` left out lists the signed-in person's personal notebook. */
export const listInput = z.strictObject({
  notebookId: notebookId.optional(),
  limit: z.int().min(1).max(PAGE_SIZE_MAX),
  cursor: cursor.optional(),
});
export const renameInput = z.strictObject({
  noteId,
  commandId,
  expectedRevision: revision,
  title: noteTitle,
});
export const archiveInput = z.strictObject({
  noteId,
  commandId,
  expectedRevision: revision,
});

export const receipt = z.strictObject({ commandId, eventId, revision });
/** Creating also says which note it made, since the caller doesn't know yet. */
export const createReceipt = receipt.extend({ noteId });
export const notePage = z.strictObject({
  items: z.array(noteListItem).max(PAGE_SIZE_MAX),
  nextCursor: cursor.nullable(),
});

export const refusalCode = z.enum([
  "forbidden",
  "not_found",
  "revision_conflict",
  "note_archived",
  "command_id_reused",
]);
export const readRefusal = z.strictObject({
  code: refusalCode.extract(["forbidden", "not_found"]),
});
export const listRefusal = z.strictObject({
  code: z.enum(["invalid_cursor", "not_found"]),
});
export const writeRefusal = z.strictObject({ code: refusalCode });

export const readOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), snapshot }),
  z.strictObject({ ok: z.literal(false), refusal: readRefusal }),
]);
export const listOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), page: notePage }),
  z.strictObject({ ok: z.literal(false), refusal: listRefusal }),
]);
export const createOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), receipt: createReceipt }),
  z.strictObject({ ok: z.literal(false), refusal: writeRefusal }),
]);
export const renameOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), receipt }),
  z.strictObject({ ok: z.literal(false), refusal: writeRefusal }),
]);

export { renameOutcome as archiveOutcome };

export type GetInput = z.infer<typeof getInput>;
export type CreateInput = z.infer<typeof createInput>;
export type ListInput = z.infer<typeof listInput>;
export type RenameInput = z.infer<typeof renameInput>;
export type ArchiveInput = z.infer<typeof archiveInput>;
export type Receipt = z.infer<typeof receipt>;
export type CreateReceipt = z.infer<typeof createReceipt>;
export type NotePage = z.infer<typeof notePage>;
export type ReadOutcome = z.infer<typeof readOutcome>;
export type ListOutcome = z.infer<typeof listOutcome>;
export type CreateOutcome = z.infer<typeof createOutcome>;
export type RenameOutcome = z.infer<typeof renameOutcome>;
export type ArchiveOutcome = z.infer<typeof renameOutcome>;
