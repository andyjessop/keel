import { runBatch, type Statement } from "../../database.ts";
import { canReach } from "./access.ts";
import type { Database } from "./deps.ts";
import { findReceipt, type Operation } from "./receipts.ts";
import type { attachmentReceipts } from "./schema.ts";

export type Receipt = typeof attachmentReceipts.$inferSelect;

export type Committed<Refusal extends string> =
  | { ok: true; receipt: Receipt }
  | {
      ok: false;
      refusal: { code: Refusal | "not_found" | "command_id_reused" };
    };

export interface Command<Refusal extends string> {
  actorId: string;
  operation: Operation;
  commandId: string;
  /** Hash of the validated input; see `inputHash`. */
  hash: string;
  /** Guarded writes. The receipt insert comes after the write it vouches for. */
  statements: readonly Statement[];
  /** Why nothing was written, from current state. Only called when no receipt exists. */
  diagnose: () => Promise<Refusal>;
}

/**
 * Applies a command once, as notes' `commit` does, over attachment receipts.
 * Before and after the guarded batch it looks for the actor's receipt for this
 * command id:
 *
 * - found, for the same input, and the actor can still reach the note: the
 *   original receipt;
 * - found, but the actor can no longer reach the note: not found, so a
 *   cached receipt never outlives revoked access;
 * - found, for different input: the id was reused;
 * - not found: the batch runs, and if it wrote nothing the refusal is worked
 *   out from the state as it is now.
 *
 * Two requests racing on one key can't both commit: the receipt's primary key
 * makes the second batch fail whole, and that request then finds the first
 * one's receipt.
 */
export async function commit<Refusal extends string>(
  db: Database,
  command: Command<Refusal>,
): Promise<Committed<Refusal>> {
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

/** A stored receipt for the same command: what it said, if this actor may still hear it. */
export async function replay<Refusal extends string>(
  db: Database,
  command: Pick<Command<Refusal>, "actorId" | "hash">,
  stored: Receipt,
): Promise<Committed<Refusal>> {
  if (!(await canReach(db, command.actorId, stored.noteId))) {
    return { ok: false, refusal: { code: "not_found" } };
  }
  if (stored.inputHash !== command.hash) {
    return { ok: false, refusal: { code: "command_id_reused" } };
  }
  return { ok: true, receipt: stored };
}
