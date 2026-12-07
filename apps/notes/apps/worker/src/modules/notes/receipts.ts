import { and, eq, type SQL, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import { notebookMembers, notebooks } from "../notebooks/public.ts";
import { commandReceipts, notes } from "./schema.ts";

export type Operation = "notes.create" | "notes.rename" | "notes.archive";

export { inputHash } from "../../input-hash.ts";

/** The receipt for one actor's command, if that command committed. */
export function findReceipt(
  db: DrizzleD1Database,
  actorId: string,
  operation: Operation,
  commandId: string,
): Promise<typeof commandReceipts.$inferSelect | undefined> {
  return db
    .select()
    .from(commandReceipts)
    .where(receiptKey(actorId, operation, commandId))
    .get();
}

function receiptKey(
  actorId: string,
  operation: Operation,
  commandId: string,
): SQL | undefined {
  return and(
    eq(commandReceipts.actorId, actorId),
    eq(commandReceipts.operation, operation),
    eq(commandReceipts.commandId, commandId),
  );
}

/** True while no receipt exists for the key. Guards a write against running twice. */
export function noReceiptYet(
  actorId: string,
  operation: Operation,
  commandId: string,
): SQL {
  return sql`NOT EXISTS (SELECT 1 FROM ${commandReceipts} WHERE ${receiptKey(actorId, operation, commandId)})`;
}

/** True for notes in a notebook the actor belongs to. The one access rule. */
export function inActorsNotebook(actorId: string): SQL {
  return sql`${notes.notebookId} IN (SELECT ${notebookMembers.notebookId} FROM ${notebookMembers} WHERE ${notebookMembers.userId} = ${actorId})`;
}

export interface ReceiptFields {
  actorId: string;
  operation: Operation;
  commandId: string;
  hash: string;
  noteId: string;
  /** This attempt's event id. Only the row this attempt wrote carries it. */
  eventId: string;
  now: number;
}

/**
 * Inserts the command's receipt from the note row, but only if that row
 * carries this attempt's event id. If the guarded insert or update before it
 * matched nothing, no row has that id, this selects nothing and no receipt is
 * written. D1 would not stop the batch on zero matched rows by itself.
 */
export function receiptFromNote(fields: ReceiptFields): SQL {
  return sql`
    INSERT INTO command_receipt
      (actor_id, operation, command_id, input_hash, note_id, event_id, revision, created_at)
    SELECT ${fields.actorId}, ${fields.operation}, ${fields.commandId}, ${fields.hash},
           ${notes.id}, ${notes.lastEventId}, ${notes.revision}, ${fields.now}
    FROM ${notes}
    WHERE ${notes.id} = ${fields.noteId} AND ${notes.lastEventId} = ${fields.eventId}`;
}

/**
 * Raises the revision of the notebook that holds the note this attempt wrote,
 * but only if the note carries this attempt's event id. A write that matched
 * nothing leaves no such note, so nothing is raised. It runs in the same
 * batch as the write, so the notebook's watermark moves exactly when a change
 * commits: once per change, never on a refusal, never on a replay.
 */
export function bumpNotebook(noteId: string, eventId: string): SQL {
  return sql`
    UPDATE ${notebooks}
    SET revision = revision + 1
    WHERE ${notebooks.id} = (
      SELECT ${notes.notebookId} FROM ${notes}
      WHERE ${notes.id} = ${noteId} AND ${notes.lastEventId} = ${eventId})`;
}
