import { and, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import { runBatch, type Statement } from "../../database.ts";
import type { Database } from "./deps.ts";
import { findReceipt, inActorsNotebook, type Operation } from "./receipts.ts";
import { notes } from "./schema.ts";

export type WriteRefusalCode =
  | "not_found"
  | "revision_conflict"
  | "note_archived"
  | "command_id_reused";

export type Committed =
  | {
      ok: true;
      receipt: {
        commandId: string;
        eventId: string;
        revision: number;
        noteId: string;
      };
    }
  | { ok: false; refusal: { code: WriteRefusalCode } };

export interface Command {
  actorId: string;
  operation: Operation;
  commandId: string;
  /** Hash of the validated input; see `inputHash`. */
  hash: string;
  /**
   * Guarded writes. The last one inserts the receipt only if an earlier
   * statement in the batch really changed the note, so a write that matched
   * no rows cannot leave a success receipt behind.
   */
  statements: readonly Statement[];
  /** Why nothing was written, from current state. Only called when no receipt exists. */
  diagnose: () => Promise<WriteRefusalCode>;
}

/** Can this actor see this note right now? */
export async function canAccess(
  db: DrizzleD1Database,
  actorId: string,
  noteId: string,
): Promise<boolean> {
  const row = await db
    .select({ id: notes.id })
    .from(notes)
    .where(and(eq(notes.id, noteId), inActorsNotebook(actorId)))
    .get();
  return row !== undefined;
}

/**
 * Applies a command once. Before and after the write it looks for the
 * actor's receipt for this command id:
 *
 * - found, for the same input, and the actor can still reach the note: the
 *   original receipt comes back, whatever the note looks like now;
 * - found, but the actor can no longer reach the note: not found, so a
 *   cached receipt never outlives revoked access;
 * - found, for different input: the id was reused;
 * - not found: the guarded batch runs. If it wrote nothing, the refusal is
 *   worked out from current state.
 *
 * Two requests racing on one key cannot both commit: the receipt's primary
 * key makes the second batch fail whole, and that request then finds the
 * first one's receipt.
 */
export async function commit(
  db: Database,
  command: Command,
): Promise<Committed> {
  const { actorId, operation, commandId } = command;
  const earlier = await findReceipt(db, actorId, operation, commandId);
  if (earlier) {
    return replay(db, command, earlier);
  }

  let failure: unknown;
  try {
    await runBatch(db, command.statements);
  } catch (error) {
    failure = error;
  }

  const stored = await findReceipt(db, actorId, operation, commandId);
  if (stored) {
    return replay(db, command, stored);
  }
  if (failure !== undefined) {
    throw failure;
  }
  return { ok: false, refusal: { code: await command.diagnose() } };
}

async function replay(
  db: DrizzleD1Database,
  command: Command,
  stored: NonNullable<Awaited<ReturnType<typeof findReceipt>>>,
): Promise<Committed> {
  if (!(await canAccess(db, command.actorId, stored.noteId))) {
    return { ok: false, refusal: { code: "not_found" } };
  }
  if (stored.inputHash !== command.hash) {
    return { ok: false, refusal: { code: "command_id_reused" } };
  }
  return {
    ok: true,
    receipt: {
      commandId: command.commandId,
      eventId: stored.eventId,
      revision: stored.revision,
      noteId: stored.noteId,
    },
  };
}
