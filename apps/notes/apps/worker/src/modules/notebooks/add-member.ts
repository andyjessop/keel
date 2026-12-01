import type {
  AddMemberInput,
  AddMemberOutcome,
} from "@keel-notes/contracts/notebooks";
import { and, eq, sql } from "drizzle-orm";

import { inputHash } from "../../input-hash.ts";
import type { Actor } from "../session/public.ts";
import { user } from "../session/public.ts";
import { actorIsOwner, roleOf } from "./access.ts";
import type { NotebooksDeps } from "./deps.ts";
import {
  commitMembership,
  noMembershipReceiptYet,
  receiptFromNotebook,
  thisAttemptChanged,
} from "./membership.ts";
import { notebookMembers, notebooks } from "./schema.ts";

const OPERATION = "notebooks.add_member";

/**
 * Shares a notebook with an existing account, by the email the owner typed.
 *
 * One D1 batch holds everything. The first statement is the authority: it
 * raises the notebook's revisions only if the actor owns the notebook right
 * now, the members revision is the one they saw, the email belongs to an
 * account that is not yet a member, and this command has not already
 * committed. The member row and the receipt are written only on the notebook
 * row that statement changed, so a refusal leaves no member, no receipt and
 * no revision change.
 */
export async function addMember(
  deps: NotebooksDeps,
  actor: Actor,
  input: AddMemberInput,
): Promise<AddMemberOutcome> {
  const { db } = deps;
  const now = deps.now();
  const eventId = deps.newEventId();
  // Better Auth stores emails in lower case, so match on the lower-cased input.
  const email = input.email.toLowerCase();
  const hash = await inputHash(OPERATION, { ...input, email });
  const targetId = sql`(SELECT ${user.id} FROM ${user} WHERE ${user.email} = ${email})`;

  const result = await commitMembership(db, {
    actorId: actor.userId,
    operation: OPERATION,
    notebookId: input.notebookId,
    commandId: input.commandId,
    hash,
    statements: [
      db
        .update(notebooks)
        .set({
          revision: sql`${notebooks.revision} + 1`,
          membersRevision: sql`${notebooks.membersRevision} + 1`,
          lastEventId: eventId,
        })
        .where(
          and(
            eq(notebooks.id, input.notebookId),
            eq(notebooks.membersRevision, input.expectedRevision),
            actorIsOwner(input.notebookId, actor.userId),
            sql`${targetId} IS NOT NULL`,
            sql`NOT EXISTS (SELECT 1 FROM ${notebookMembers} WHERE ${notebookMembers.notebookId} = ${input.notebookId} AND ${notebookMembers.userId} = ${targetId})`,
            noMembershipReceiptYet(actor.userId, OPERATION, input.commandId),
          ),
        ),
      sql`
        INSERT INTO notebook_member (notebook_id, user_id, role, created_at)
        SELECT ${input.notebookId}, ${user.id}, 'member', ${now}
        FROM ${user}
        WHERE ${user.email} = ${email}
          AND ${thisAttemptChanged(input.notebookId, eventId)}`,
      receiptFromNotebook({
        actorId: actor.userId,
        operation: OPERATION,
        commandId: input.commandId,
        hash,
        notebookId: input.notebookId,
        eventId,
        now,
      }),
    ],
    diagnose: async () => {
      const role = await roleOf(db, input.notebookId, actor.userId);
      if (role === undefined) {
        return "not_found";
      }
      if (role !== "owner") {
        return "forbidden";
      }
      const target = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .get();
      if (target === undefined) {
        return "not_a_user";
      }
      if ((await roleOf(db, input.notebookId, target.id)) !== undefined) {
        return "already_member";
      }
      return "revision_conflict";
    },
  });
  return result;
}
