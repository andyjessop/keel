import type { CreateInput, CreateOutcome } from "@keel-notes/contracts/notes";
import { sql } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import { commit } from "./commit.ts";
import type { NotesDeps } from "./deps.ts";
import { inputHash, noReceiptYet, receiptFromNote } from "./receipts.ts";
import { notebookMembers, notebooks } from "./schema.ts";

const OPERATION = "notes.create";

/** Every person's one notebook, for now. Sharing adds members to notebooks like it. */
export function personalNotebookId(actor: Actor): string {
  return `personal-${actor.userId}`;
}

/**
 * Creates a note in the actor's personal notebook, once per command id.
 *
 * One D1 batch holds everything, so it commits whole or not at all: make
 * sure the personal notebook and the actor's membership exist, insert the
 * note unless this command already committed, then record the receipt from
 * the note row that this very attempt inserted.
 */
export async function createNote(
  deps: NotesDeps,
  actor: Actor,
  input: CreateInput,
): Promise<CreateOutcome> {
  const { db } = deps;
  const now = deps.now();
  const noteId = deps.newNoteId();
  const eventId = deps.newEventId();
  const notebookId = personalNotebookId(actor);
  const hash = await inputHash(OPERATION, input);
  const guard = noReceiptYet(actor.userId, OPERATION, input.commandId);

  const result = await commit(db, {
    actorId: actor.userId,
    operation: OPERATION,
    commandId: input.commandId,
    hash,
    statements: [
      db
        .insert(notebooks)
        .values({ id: notebookId, createdAt: now })
        .onConflictDoNothing(),
      db
        .insert(notebookMembers)
        .values({
          notebookId,
          userId: actor.userId,
          role: "owner",
          createdAt: now,
        })
        .onConflictDoNothing(),
      sql`
        INSERT INTO note
          (id, notebook_id, title, body, archived, revision, last_event_id, created_at, updated_at)
        SELECT ${noteId}, ${notebookId}, ${input.title}, ${input.body}, 0, 1, ${eventId}, ${now}, ${now}
        WHERE ${guard}
          AND EXISTS (
            SELECT 1 FROM ${notebookMembers}
            WHERE ${notebookMembers.notebookId} = ${notebookId}
              AND ${notebookMembers.userId} = ${actor.userId})`,
      receiptFromNote({
        actorId: actor.userId,
        operation: OPERATION,
        commandId: input.commandId,
        hash,
        noteId,
        eventId,
        now,
      }),
    ],
    // Only an existing receipt can stop this insert, and `commit` has
    // already looked for one. Reaching here is a bug, not a refusal.
    diagnose: () => {
      throw new Error(
        "The guarded note insert wrote nothing and left no receipt.",
      );
    },
  });
  return result.ok
    ? { ok: true, receipt: result.receipt }
    : { ok: false, refusal: result.refusal };
}
