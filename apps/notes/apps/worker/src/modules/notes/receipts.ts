import { and, eq, type SQL, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import { commandReceipts, notebookMembers, notes } from "./schema.ts";

export type Operation = "notes.create" | "notes.rename" | "notes.archive";

/** Sorts object keys recursively so equal inputs always serialise equally. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, member]) => member !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, member]) => [key, canonical(member)]),
    );
  }
  return value;
}

/**
 * A SHA-256 of the operation and its validated input, without the command
 * id (the id is the key, not part of what the key vouches for). The same
 * intent always hashes the same; any change to the title, body, target note
 * or expected revision changes it.
 */
export async function inputHash(
  operation: Operation,
  input: Record<string, unknown>,
): Promise<string> {
  const { commandId: _commandId, ...rest } = input;
  const bytes = new TextEncoder().encode(
    JSON.stringify(canonical({ operation, ...rest })),
  );
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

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
