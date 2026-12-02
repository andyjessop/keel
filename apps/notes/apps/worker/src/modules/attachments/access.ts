import { and, eq, type SQL, sql } from "drizzle-orm";

import type { Database } from "../../database.ts";
import { inActorsNotebook, notes } from "../notes/public.ts";
import { attachments } from "./schema.ts";

/**
 * True for attachments on a note in a notebook the actor belongs to right now.
 * Every read and write of an attachment asks this in its own statement, so a
 * removed member's next request finds nothing: there is no cached permission.
 */
export function onActorsNote(actorId: string): SQL {
  return sql`${attachments.noteId} IN (SELECT ${notes.id} FROM ${notes} WHERE ${inActorsNotebook(actorId)})`;
}

/** The note, if the actor can reach it, and whether it is archived. */
export function reachableNote(
  db: Database,
  actorId: string,
  noteId: string,
): Promise<{ id: string; archived: boolean } | undefined> {
  return db
    .select({ id: notes.id, archived: notes.archived })
    .from(notes)
    .where(and(eq(notes.id, noteId), inActorsNotebook(actorId)))
    .get();
}

export type AttachmentRow = typeof attachments.$inferSelect;

export type Found =
  | { found: true; row: AttachmentRow }
  | { found: false; refusal: "not_found" | "forbidden" };

/**
 * An attachment the actor is entitled to change: on a note they can reach,
 * and reserved by them. A person who can't reach the note, or an id that
 * doesn't exist, is `not_found`. A member who didn't reserve it is
 * `forbidden`, which the HTTP adapter conceals the same way.
 */
export async function findForUploader(
  db: Database,
  actorId: string,
  attachmentId: string,
): Promise<Found> {
  const row = await db
    .select()
    .from(attachments)
    .where(and(eq(attachments.id, attachmentId), onActorsNote(actorId)))
    .get();
  if (row === undefined) {
    return { found: false, refusal: "not_found" };
  }
  if (row.uploaderId !== actorId) {
    return { found: false, refusal: "forbidden" };
  }
  return { found: true, row };
}

/** Can this actor reach this note right now? */
export async function canReach(
  db: Database,
  actorId: string,
  noteId: string,
): Promise<boolean> {
  return (await reachableNote(db, actorId, noteId)) !== undefined;
}
