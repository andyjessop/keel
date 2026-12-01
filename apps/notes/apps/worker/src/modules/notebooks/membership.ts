import { and, eq, type SQL, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import { type Database, runBatch, type Statement } from "../../database.ts";
import { roleOf } from "./access.ts";
import { notebookReceipts, notebooks } from "./schema.ts";

export type MembershipOperation =
  | "notebooks.add_member"
  | "notebooks.remove_member";

export type MembershipRefusalCode =
  | "forbidden"
  | "not_found"
  | "not_a_user"
  | "already_member"
  | "revision_conflict"
  | "command_id_reused"
  | "cannot_remove_owner";

/** Refusals every membership command can meet, whatever its own rules are. */
type CommonRefusal = "forbidden" | "not_found" | "command_id_reused";

export type MembershipCommitted<Code extends MembershipRefusalCode> =
  | {
      ok: true;
      receipt: {
        commandId: string;
        eventId: string;
        revision: number;
        membersRevision: number;
      };
    }
  | { ok: false; refusal: { code: Code | CommonRefusal } };

export interface MembershipCommand<Code extends MembershipRefusalCode> {
  actorId: string;
  operation: MembershipOperation;
  notebookId: string;
  commandId: string;
  /** Hash of the validated input; see `inputHash`. */
  hash: string;
  /**
   * The guarded writes. The first changes the notebook only if every rule
   * holds, and stamps this attempt's event id on it. The rest run only where
   * the notebook carries that id, and the last inserts the receipt, so a
   * command that changed nothing leaves no receipt and no revision bump.
   */
  statements: readonly Statement[];
  /** Why nothing was written, from current state. Only called when no receipt exists. */
  diagnose: () => Promise<Code>;
}

function receiptKey(
  actorId: string,
  operation: MembershipOperation,
  commandId: string,
): SQL | undefined {
  return and(
    eq(notebookReceipts.actorId, actorId),
    eq(notebookReceipts.operation, operation),
    eq(notebookReceipts.commandId, commandId),
  );
}

/** True while no receipt exists for the key. Guards a write against running twice. */
export function noMembershipReceiptYet(
  actorId: string,
  operation: MembershipOperation,
  commandId: string,
): SQL {
  return sql`NOT EXISTS (SELECT 1 FROM ${notebookReceipts} WHERE ${receiptKey(actorId, operation, commandId)})`;
}

/**
 * Inserts the command's receipt from the notebook row, but only if that row
 * carries this attempt's event id. If the guarded update matched nothing no
 * row has that id, this selects nothing and no receipt is written.
 */
export function receiptFromNotebook(fields: {
  actorId: string;
  operation: MembershipOperation;
  commandId: string;
  hash: string;
  notebookId: string;
  eventId: string;
  now: number;
}): SQL {
  return sql`
    INSERT INTO notebook_command_receipt
      (actor_id, operation, command_id, input_hash, notebook_id, event_id, revision, members_revision, created_at)
    SELECT ${fields.actorId}, ${fields.operation}, ${fields.commandId}, ${fields.hash},
           ${notebooks.id}, ${notebooks.lastEventId}, ${notebooks.revision}, ${notebooks.membersRevision}, ${fields.now}
    FROM ${notebooks}
    WHERE ${notebooks.id} = ${fields.notebookId} AND ${notebooks.lastEventId} = ${fields.eventId}`;
}

/** True only on the notebook row this attempt just changed. Gates the writes after the guarded update. */
export function thisAttemptChanged(notebookId: string, eventId: string): SQL {
  return sql`EXISTS (SELECT 1 FROM ${notebooks} WHERE ${notebooks.id} = ${notebookId} AND ${notebooks.lastEventId} = ${eventId})`;
}

async function findReceipt(
  db: DrizzleD1Database,
  command: MembershipCommand<MembershipRefusalCode>,
): Promise<typeof notebookReceipts.$inferSelect | undefined> {
  return db
    .select()
    .from(notebookReceipts)
    .where(receiptKey(command.actorId, command.operation, command.commandId))
    .get();
}

/**
 * Applies a membership command once, as `commit` does for a note. A stored
 * receipt is replayed only if the actor is still the notebook's owner right
 * now (so a cached receipt never outlives lost access) and the input is the
 * same one. Otherwise the guarded batch runs, and if it wrote nothing the
 * refusal is worked out from current state.
 */
export async function commitMembership<Code extends MembershipRefusalCode>(
  db: Database,
  command: MembershipCommand<Code>,
): Promise<MembershipCommitted<Code>> {
  const earlier = await findReceipt(db, command);
  if (earlier) {
    return replay(db, command, earlier);
  }

  let failure: unknown;
  try {
    await runBatch(db, command.statements);
  } catch (error) {
    failure = error;
  }

  const stored = await findReceipt(db, command);
  if (stored) {
    return replay(db, command, stored);
  }
  if (failure !== undefined) {
    throw failure;
  }
  return { ok: false, refusal: { code: await command.diagnose() } };
}

async function replay<Code extends MembershipRefusalCode>(
  db: DrizzleD1Database,
  command: MembershipCommand<Code>,
  stored: typeof notebookReceipts.$inferSelect,
): Promise<MembershipCommitted<Code>> {
  const role = await roleOf(db, stored.notebookId, command.actorId);
  if (role === undefined) {
    return { ok: false, refusal: { code: "not_found" } };
  }
  if (role !== "owner") {
    return { ok: false, refusal: { code: "forbidden" } };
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
      membersRevision: stored.membersRevision,
    },
  };
}
