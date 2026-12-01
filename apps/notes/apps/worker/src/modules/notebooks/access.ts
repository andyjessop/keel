import { and, eq, type SQL, sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import type { Statement } from "../../database.ts";
import type { Actor } from "../session/public.ts";
import { notebookMembers, notebooks } from "./schema.ts";

/** Every person's own notebook. They are its owner, and may add members to it. */
export function personalNotebookId(actor: Pick<Actor, "userId">): string {
  return `personal-${actor.userId}`;
}

/** What a new personal notebook is called. Other members see this name. */
export function personalNotebookName(actor: Pick<Actor, "name">): string {
  return `${actor.name}'s notes`;
}

/**
 * Statements that make sure the actor's personal notebook and their
 * ownership of it exist. Both ignore a row that is already there, so they are
 * safe to repeat, and neither changes the notebook's revision: nothing
 * anyone can see has changed.
 */
export function ensurePersonalNotebook(
  db: DrizzleD1Database,
  actor: Actor,
  now: number,
): Statement[] {
  const id = personalNotebookId(actor);
  return [
    db
      .insert(notebooks)
      .values({ id, name: personalNotebookName(actor), createdAt: now })
      .onConflictDoNothing(),
    db
      .insert(notebookMembers)
      .values({
        notebookId: id,
        userId: actor.userId,
        role: "owner",
        createdAt: now,
      })
      .onConflictDoNothing(),
  ];
}

/** True while the actor is a member of the notebook. The one access rule. */
export function actorIsMember(notebookId: string, actorId: string): SQL {
  return sql`EXISTS (SELECT 1 FROM ${notebookMembers} WHERE ${notebookMembers.notebookId} = ${notebookId} AND ${notebookMembers.userId} = ${actorId})`;
}

/** True while the actor is the owner of the notebook. */
export function actorIsOwner(notebookId: string, actorId: string): SQL {
  return sql`EXISTS (SELECT 1 FROM ${notebookMembers} WHERE ${notebookMembers.notebookId} = ${notebookId} AND ${notebookMembers.userId} = ${actorId} AND ${notebookMembers.role} = 'owner')`;
}

/** The actor's role in the notebook right now, or undefined if they are not in it. */
export async function roleOf(
  db: DrizzleD1Database,
  notebookId: string,
  actorId: string,
): Promise<"owner" | "member" | undefined> {
  const row = await db
    .select({ role: notebookMembers.role })
    .from(notebookMembers)
    .where(
      and(
        eq(notebookMembers.notebookId, notebookId),
        eq(notebookMembers.userId, actorId),
      ),
    )
    .get();
  if (row === undefined) {
    return undefined;
  }
  return row.role === "owner" ? "owner" : "member";
}
