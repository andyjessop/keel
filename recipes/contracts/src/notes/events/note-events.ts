import { z } from "zod";
import { eventId, noteId, noteTitle, revision } from "../model.ts";

// This public producer's CloudEvents profile uses a fixed URI source, a UUID
// id, an opaque resource subject and JSON event data. Other producers can
// choose their own profiles. Never add a private row to a browser event.
const envelope = z.strictObject({
  specversion: z.literal("1.0"),
  source: z.literal("urn:example:notes"),
  id: eventId,
  subject: noteId,
  time: z.iso.datetime({ offset: true }),
  datacontenttype: z.literal("application/json"),
});
export const renamedData = z.strictObject({ revision, title: noteTitle });
export const archivedData = z.strictObject({ revision });
export const noteRenamed = envelope.extend({
  type: z.literal("dev.keel.notes.renamed.v1"),
  data: renamedData,
});
export const noteArchived = envelope.extend({
  type: z.literal("dev.keel.notes.archived.v1"),
  data: archivedData,
});
export const publicNoteEvent = z.discriminatedUnion("type", [noteRenamed, noteArchived]);
export type PublicNoteEvent = z.infer<typeof publicNoteEvent>;
