import type {
  ListNotebooksInput,
  ListNotebooksOutcome,
} from "@keel-notes/contracts/notebooks";
import { eq, sql } from "drizzle-orm";

import { runBatch } from "../../database.ts";
import type { Actor } from "../session/public.ts";
import { ensurePersonalNotebook, personalNotebookId } from "./access.ts";
import type { NotebooksDeps } from "./deps.ts";
import { notebookMembers, notebooks } from "./schema.ts";

interface NotebookRow {
  id: string;
  name: string;
  revision: number;
  role: string;
}

/**
 * The notebooks the actor belongs to right now, their personal one first.
 * Membership is read from D1 on every call; nothing is cached. The first
 * time a person asks, their personal notebook is created (it changes nothing
 * anyone else can see, so it leaves the revision at zero).
 */
export async function listNotebooks(
  deps: NotebooksDeps,
  actor: Actor,
  _input: ListNotebooksInput,
): Promise<ListNotebooksOutcome> {
  const { db } = deps;
  const personal = personalNotebookId(actor);
  const read = (): Promise<NotebookRow[]> =>
    db
      .select({
        id: notebooks.id,
        name: notebooks.name,
        revision: notebooks.revision,
        role: notebookMembers.role,
      })
      .from(notebookMembers)
      .innerJoin(notebooks, eq(notebooks.id, notebookMembers.notebookId))
      .where(eq(notebookMembers.userId, actor.userId))
      .orderBy(
        sql`${notebooks.id} = ${personal} DESC`,
        notebooks.name,
        notebooks.id,
      );

  let rows = await read();
  if (!rows.some((row) => row.id === personal)) {
    await runBatch(db, ensurePersonalNotebook(db, actor, deps.now()));
    rows = await read();
  }
  return {
    ok: true,
    notebooks: {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        role: row.role === "owner" ? "owner" : "member",
        personal: row.id === personal,
        revision: row.revision,
      })),
    },
  };
}
