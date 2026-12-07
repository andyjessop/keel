import {
  type ListInput,
  type ListOutcome,
  type NotePage,
  PAGE_SIZE_DEFAULT,
} from "@keel-notes/contracts/notes";
import { and, desc, eq, lt, or, type SQL } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import { personalNotebookId, roleOf } from "../notebooks/public.ts";
import type { Actor } from "../session/public.ts";
import { decodeCursor, encodeCursor, type Position } from "./cursor.ts";
import type { NotesDeps } from "./deps.ts";
import { inActorsNotebook } from "./receipts.ts";
import { notes } from "./schema.ts";

/**
 * One page of a notebook's active notes, most recently changed first, with
 * ties on the timestamp broken by id so the order is total. The notebook is
 * the one the input names, or the actor's personal notebook when it names
 * none. A notebook the actor does not belong to is `not_found`, the same
 * answer as for one that does not exist.
 *
 * It reads one row more than asked for: if that row exists there is another
 * page, and the cursor names the last row that is returned. The cursor is
 * exclusive, so a row is never repeated. The order is mutable, though: a note
 * changed while someone pages moves to the front, so a reader may see it
 * twice or miss an older neighbour. Each page is still correct when read.
 */
export async function listNotes(
  deps: NotesDeps,
  actor: Actor,
  input: ListInput,
): Promise<ListOutcome> {
  const after = input.cursor === undefined ? null : decodeCursor(input.cursor);
  if (input.cursor !== undefined && after === null) {
    return { ok: false, refusal: { code: "invalid_cursor" } };
  }

  const notebookId = input.notebookId ?? personalNotebookId(actor);
  if (
    input.notebookId !== undefined &&
    input.notebookId !== personalNotebookId(actor) &&
    (await roleOf(deps.db, input.notebookId, actor.userId)) === undefined
  ) {
    return { ok: false, refusal: { code: "not_found" } };
  }

  const rows = await notePageQuery(
    deps.db,
    notebookId,
    input.limit,
    after,
    inActorsNotebook(actor.userId),
  );
  return { ok: true, page: toNotePage(rows, input.limit) };
}

/**
 * The query behind every page of a notebook's notes: active notes, most
 * recently changed first, one row past `limit` so the caller can tell whether
 * another page exists. `scope` is an extra condition. A listing for one
 * person passes the membership rule there; the live projection leaves it out
 * because it reads the member set in the same batch and sends only to members.
 * It is returned unexecuted so a caller can run it inside a D1 batch.
 */
// biome-ignore lint/nursery/useExplicitType: Drizzle's select builder has no short name, and callers batch it unexecuted.
export function notePageQuery(
  db: DrizzleD1Database,
  notebookId: string,
  limit: number,
  after: Position | null,
  scope?: SQL,
) {
  return db
    .select({
      id: notes.id,
      title: notes.title,
      archived: notes.archived,
      updatedAt: notes.updatedAt,
      revision: notes.revision,
    })
    .from(notes)
    .where(
      and(
        eq(notes.notebookId, notebookId),
        scope,
        eq(notes.archived, false),
        after
          ? or(
              lt(notes.updatedAt, after.updatedAt),
              and(eq(notes.updatedAt, after.updatedAt), lt(notes.id, after.id)),
            )
          : undefined,
      ),
    )
    .orderBy(desc(notes.updatedAt), desc(notes.id))
    .limit(limit + 1);
}

type PageRow = Awaited<ReturnType<typeof notePageQuery>>[number];

/** The page `notePageQuery`'s rows make: `limit` items and a cursor if one more row came back. */
export function toNotePage(rows: readonly PageRow[], limit: number): NotePage {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map((row) => ({
      id: row.id,
      title: row.title,
      archived: row.archived,
      updatedAt: new Date(row.updatedAt).toISOString(),
      revision: row.revision,
    })),
    nextCursor:
      rows.length > limit && last
        ? encodeCursor({ updatedAt: last.updatedAt, id: last.id })
        : null,
  };
}

/**
 * The first page a live notebook connection sends: the same projection the
 * HTTP list returns without a cursor, split into the query (to run inside the
 * object's one D1 batch) and the mapping of its rows.
 */
export const firstPageProjection = {
  query: (
    db: DrizzleD1Database,
    notebookId: string,
  ): ReturnType<typeof notePageQuery> =>
    notePageQuery(db, notebookId, PAGE_SIZE_DEFAULT, null),
  page: (rows: readonly PageRow[]): NotePage =>
    toNotePage(rows, PAGE_SIZE_DEFAULT),
};
