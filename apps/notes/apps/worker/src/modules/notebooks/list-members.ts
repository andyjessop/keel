import type {
  ListMembersInput,
  ListMembersOutcome,
} from "@keel-notes/contracts/notebooks";
import { asc, eq, sql } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import { user } from "../session/public.ts";
import { roleOf } from "./access.ts";
import type { NotebooksDeps } from "./deps.ts";
import { notebookMembers, notebooks } from "./schema.ts";

/**
 * Who belongs to a notebook, for anyone who belongs to it. A person who does
 * not belong gets the same answer as for a notebook that does not exist.
 * Names and roles only: an email address never leaves the Worker.
 */
export async function listMembers(
  deps: NotebooksDeps,
  actor: Actor,
  input: ListMembersInput,
): Promise<ListMembersOutcome> {
  const { db } = deps;
  if ((await roleOf(db, input.notebookId, actor.userId)) === undefined) {
    return { ok: false, refusal: { code: "not_found" } };
  }
  const [book, rows] = await Promise.all([
    db
      .select({ membersRevision: notebooks.membersRevision })
      .from(notebooks)
      .where(eq(notebooks.id, input.notebookId))
      .get(),
    db
      .select({
        userId: user.id,
        name: user.name,
        role: notebookMembers.role,
      })
      .from(notebookMembers)
      .innerJoin(user, eq(user.id, notebookMembers.userId))
      .where(eq(notebookMembers.notebookId, input.notebookId))
      .orderBy(
        sql`${notebookMembers.role} = 'owner' DESC`,
        asc(user.name),
        asc(user.id),
      ),
  ]);
  if (book === undefined) {
    return { ok: false, refusal: { code: "not_found" } };
  }
  return {
    ok: true,
    members: {
      notebookId: input.notebookId,
      membersRevision: book.membersRevision,
      members: rows.map((row) => ({
        userId: row.userId,
        name: row.name,
        role: row.role === "owner" ? "owner" : "member",
      })),
    },
  };
}
