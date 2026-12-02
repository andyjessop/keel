import { z } from "zod";
import {
  attachmentId,
  attachmentSize,
  fileName,
} from "../../attachments/model.ts";
import { notebookId, notebookRevision } from "../../notebooks/model.ts";
import { eventId, noteId, noteTitle } from "../model.ts";

/**
 * The public events a committed note change produces, as CloudEvents 1.0. A
 * note changes when it is created, renamed or archived, and when an attachment
 * becomes ready on it.
 *
 * This producer's profile: the source is a fixed URI, the id is the commit's
 * event id (the same UUID the caller's receipt carries), the subject is the
 * note, and the data is JSON. Every field is audience-safe: a member of the
 * notebook may read all of them. The note's body, the actor's email and the
 * actor's identity are not here. Who did it is kept privately on the
 * producer's outbox row, because the audience-safe record of a change is
 * smaller than the reason it happened.
 *
 * `notebookRevision` is the notebook's watermark after this change commits.
 * Every commit gets its own, so it orders one notebook's events. A membership
 * change also raises the watermark and has no event, so consecutive events
 * may skip a number.
 */
export const NOTE_EVENT_SOURCE = "urn:keel:notes";

const envelope = z.strictObject({
  specversion: z.literal("1.0"),
  source: z.literal(NOTE_EVENT_SOURCE),
  id: eventId,
  subject: noteId,
  time: z.iso.datetime({ offset: true }),
  datacontenttype: z.literal("application/json"),
});

/** What every note event says: where, at which watermark, and the title then. */
export const noteEventData = z.strictObject({
  notebookId,
  notebookRevision,
  title: noteTitle,
});

/**
 * What an attachment event says besides where and when: which attachment, and
 * the name and size a member sees in the list. The bytes, their hash and who
 * uploaded them are not here. The note's title is still the title then, so an
 * activity line can name the note.
 */
export const attachmentAddedData = noteEventData.extend({
  attachmentId,
  fileName,
  size: attachmentSize,
});

export const noteCreated = envelope.extend({
  type: z.literal("dev.keel.notes.created.v1"),
  data: noteEventData,
});
export const noteRenamed = envelope.extend({
  type: z.literal("dev.keel.notes.renamed.v1"),
  data: noteEventData,
});
export const noteArchived = envelope.extend({
  type: z.literal("dev.keel.notes.archived.v1"),
  data: noteEventData,
});

/** An attachment became ready on the note (the event's subject). */
export const attachmentAdded = envelope.extend({
  type: z.literal("dev.keel.notes.attachment.added.v1"),
  data: attachmentAddedData,
});

/** Envelope, type and data are checked together: a type with another type's data fails. */
export const publicNoteEvent = z.discriminatedUnion("type", [
  noteCreated,
  noteRenamed,
  noteArchived,
  attachmentAdded,
]);

export const noteEventType = z.enum([
  "dev.keel.notes.created.v1",
  "dev.keel.notes.renamed.v1",
  "dev.keel.notes.archived.v1",
  "dev.keel.notes.attachment.added.v1",
]);

export type NoteEventData = z.infer<typeof noteEventData>;
export type AttachmentAddedData = z.infer<typeof attachmentAddedData>;
export type PublicNoteEvent = z.infer<typeof publicNoteEvent>;
export type NoteEventType = z.infer<typeof noteEventType>;
