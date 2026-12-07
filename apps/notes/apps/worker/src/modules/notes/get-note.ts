import type { GetInput, ReadOutcome } from "@keel-notes/contracts/notes";
import { and, eq } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import type { NotesDeps } from "./deps.ts";
import { inActorsNotebook } from "./receipts.ts";
import { notes } from "./schema.ts";

/**
 * Reads one note the actor can reach. A note that exists but belongs to
 * someone else is indistinguishable from one that does not exist.
 */
export async function getNote(
  deps: NotesDeps,
  actor: Actor,
  input: GetInput,
): Promise<ReadOutcome> {
  const row = await deps.db
    .select()
    .from(notes)
    .where(and(eq(notes.id, input.noteId), inActorsNotebook(actor.userId)))
    .get();
  if (!row) {
    return { ok: false, refusal: { code: "not_found" } };
  }
  return {
    ok: true,
    snapshot: {
      note: {
        id: row.id,
        title: row.title,
        body: row.body,
        archived: row.archived,
        updatedAt: new Date(row.updatedAt).toISOString(),
      },
      revision: row.revision,
    },
  };
}
