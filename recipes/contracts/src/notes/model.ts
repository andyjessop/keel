import { z } from "zod";

// A note ID is opaque to callers. Only the owner assigns it.
export const noteId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export const commandId = z.uuid();
export const eventId = z.uuid();
export const revision = z.int().nonnegative();
export const noteTitle = z.string().trim().min(1).max(200);
export const note = z.strictObject({
  id: noteId,
  title: noteTitle,
  archived: z.boolean(),
});
export const snapshot = z.strictObject({ note, revision });
export type Note = z.infer<typeof note>;
export type Snapshot = z.infer<typeof snapshot>;
