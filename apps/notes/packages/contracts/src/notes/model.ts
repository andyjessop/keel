import { z } from "zod";

// A note ID is opaque to callers. Only the owner assigns it.
export const noteId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export const commandId = z.uuid();
export const eventId = z.uuid();
export const revision = z.int().nonnegative();
export const noteTitle = z.string().trim().min(1).max(200);
export const NOTE_BODY_MAX = 20_000;
export const noteBody = z.string().max(NOTE_BODY_MAX);
/** An instant on the wire: ISO 8601 in UTC, to the millisecond. */
export const updatedAt = z.iso.datetime({ precision: 3 });

/** The note the editor shows: everything the owner can read. */
export const note = z.strictObject({
  id: noteId,
  title: noteTitle,
  body: noteBody,
  archived: z.boolean(),
  updatedAt,
});
export const snapshot = z.strictObject({ note, revision });

/** The note as a list shows it: no body, but enough to act on it. */
export const noteListItem = z.strictObject({
  id: noteId,
  title: noteTitle,
  archived: z.boolean(),
  updatedAt,
  revision,
});

export type Note = z.infer<typeof note>;
export type Snapshot = z.infer<typeof snapshot>;
export type NoteListItem = z.infer<typeof noteListItem>;
