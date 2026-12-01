import type {
  RemoveMemberInput,
  RemoveMemberOutcome,
} from "@keel-notes/contracts/notebooks";
import { and, eq, sql } from "drizzle-orm";

import { inputHash } from "../../input-hash.ts";
import type { Actor } from "../session/public.ts";
import { actorIsOwner, roleOf } from "./access.ts";
import type { NotebooksDeps } from "./deps.ts";
import {
  commitMembership,
  noMembershipReceiptYet,
  receiptFromNotebook,
  thisAttemptChanged,
} from "./membership.ts";
import { notebookMembers, notebooks } from "./schema.ts";

const OPERATION = "notebooks.remove_member";

/**
 * Removes a member from a notebook. This is the operation that withdraws
 * access, and it has no HTTP knowledge: a route calls it today, and a
 * coordinator that must also close a live connection can call it too.
 *
 * It is checked against current membership inside the write. The first
 * statement raises the notebook's revisions only if the actor owns the
 * notebook now, the target is a non-owner member, the members revision is the
 * one the owner saw and this command has not already committed. The delete and
 * the receipt then run only on the notebook row that statement changed. The
 * very next request from the removed person finds no membership row, so every
 * read and write of the notebook's notes answers with the concealed not found.
 */
export async function removeMember(
  deps: NotebooksDeps,
  actor: Actor,
  input: RemoveMemberInput,
): Promise<RemoveMemberOutcome> {
  const { db } = deps;
  const now = deps.now();
  const eventId = deps.newEventId();
  const hash = await inputHash(OPERATION, input);

  return commitMembership(db, {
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
            sql`EXISTS (SELECT 1 FROM ${notebookMembers} WHERE ${notebookMembers.notebookId} = ${input.notebookId} AND ${notebookMembers.userId} = ${input.userId} AND ${notebookMembers.role} <> 'owner')`,
            noMembershipReceiptYet(actor.userId, OPERATION, input.commandId),
          ),
        ),
      sql`
        DELETE FROM ${notebookMembers}
        WHERE ${notebookMembers.notebookId} = ${input.notebookId}
          AND ${notebookMembers.userId} = ${input.userId}
          AND ${notebookMembers.role} <> 'owner'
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
      const target = await roleOf(db, input.notebookId, input.userId);
      if (target === undefined) {
        return "not_found";
      }
      if (target === "owner") {
        return "cannot_remove_owner";
      }
      return "revision_conflict";
    },
  });
}
