import type { ListInput, ListOutcome } from "@keel-notes/contracts/notes";
import { and, desc, eq, lt, or } from "drizzle-orm";

import { personalNotebookId, roleOf } from "../notebooks/public.ts";
import type { Actor } from "../session/public.ts";
import { decodeCursor, encodeCursor } from "./cursor.ts";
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

  const rows = await deps.db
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
        inActorsNotebook(actor.userId),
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
    .limit(input.limit + 1);

  const page = rows.slice(0, input.limit);
  const last = page.at(-1);
  return {
    ok: true,
    page: {
      items: page.map((row) => ({
        id: row.id,
        title: row.title,
        archived: row.archived,
        updatedAt: new Date(row.updatedAt).toISOString(),
        revision: row.revision,
      })),
      nextCursor:
        rows.length > input.limit && last
          ? encodeCursor({ updatedAt: last.updatedAt, id: last.id })
          : null,
    },
  };
}
