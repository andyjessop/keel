import { and, eq, type SQL, sql } from "drizzle-orm";

import type { Database } from "../../database.ts";
import { attachmentReceipts, attachments } from "./schema.ts";

export type Operation = "attachments.reserve" | "attachments.finalise";

export { inputHash } from "../../input-hash.ts";

/** The receipt for one actor's command, if that command committed. */
export function findReceipt(
  db: Database,
  actorId: string,
  operation: Operation,
  commandId: string,
): Promise<typeof attachmentReceipts.$inferSelect | undefined> {
  return db
    .select()
    .from(attachmentReceipts)
    .where(receiptKey(actorId, operation, commandId))
    .get();
}

function receiptKey(
  actorId: string,
  operation: Operation,
  commandId: string,
): SQL | undefined {
  return and(
    eq(attachmentReceipts.actorId, actorId),
    eq(attachmentReceipts.operation, operation),
    eq(attachmentReceipts.commandId, commandId),
  );
}

/** True while no receipt exists for the key. Guards a write against running twice. */
export function noReceiptYet(
  actorId: string,
  operation: Operation,
  commandId: string,
): SQL {
  return sql`NOT EXISTS (SELECT 1 FROM ${attachmentReceipts} WHERE ${receiptKey(actorId, operation, commandId)})`;
}

export interface ReceiptFields {
  actorId: string;
  operation: Operation;
  commandId: string;
  hash: string;
  /** The attachment this attempt wrote, found by the event id its row carries. */
  attachmentId: string;
  eventId: string;
  now: number;
}

/**
 * Inserts the command's receipt from the attachment row, but only if that row
 * carries this attempt's event id. If the guarded insert or update before it
 * matched nothing, no row has that id, this selects nothing and no receipt is
 * written. D1 would not stop the batch on zero matched rows by itself.
 *
 * A finalise receipt also copies the notebook's revision, which must already
 * be the one this commit produced, so it runs after `bumpNotebook`. A reserve
 * receipt has no event and no revision: nothing a member can see has changed.
 */
export function receiptFromAttachment(
  fields: ReceiptFields,
  publishes: boolean,
): SQL {
  return sql`
    INSERT INTO ${attachmentReceipts}
      (actor_id, operation, command_id, input_hash, note_id, attachment_id, event_id, revision, created_at)
    SELECT ${fields.actorId}, ${fields.operation}, ${fields.commandId}, ${fields.hash},
           note.id, ${attachments.id},
           ${publishes ? sql`${attachments.lastEventId}` : sql`NULL`},
           ${publishes ? sql`notebook.revision` : sql`NULL`},
           ${fields.now}
    FROM ${attachments}
      JOIN note ON note.id = ${attachments.noteId}
      JOIN notebook ON notebook.id = note.notebook_id
    WHERE ${attachments.id} = ${fields.attachmentId} AND ${attachments.lastEventId} = ${fields.eventId}`;
}

/**
 * Raises the revision of the notebook that holds the note this attempt's
 * attachment belongs to, but only if the attachment carries this attempt's
 * event id. Same guard as every other write: it moves exactly when a change
 * commits, once, never on a refusal or a replay.
 */
export function bumpNotebook(attachmentId: string, eventId: string): SQL {
  return sql`
    UPDATE notebook
    SET revision = revision + 1
    WHERE id = (
      SELECT note.notebook_id FROM ${attachments}
        JOIN note ON note.id = ${attachments.noteId}
      WHERE ${attachments.id} = ${attachmentId} AND ${attachments.lastEventId} = ${eventId})`;
}
