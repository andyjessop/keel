import type { CreateInput, CreateOutcome } from "@keel-notes/contracts/notes";
import { sql } from "drizzle-orm";

import {
  actorIsMember,
  ensurePersonalNotebook,
  personalNotebookId,
} from "../notebooks/public.ts";
import type { Actor } from "../session/public.ts";
import { commit } from "./commit.ts";
import type { NotesDeps } from "./deps.ts";
import { outboxForNote } from "./events.ts";
import {
  bumpNotebook,
  inputHash,
  noReceiptYet,
  receiptFromNote,
} from "./receipts.ts";

const OPERATION = "notes.create";

/**
 * Creates a note in a notebook the actor belongs to, once per command id. The
 * notebook is the one the input names, or the actor's personal notebook when
 * it names none.
 *
 * One D1 batch holds everything, so it commits whole or not at all: make
 * sure the personal notebook and the actor's membership exist (only when
 * that is the target), insert the note unless this command already committed
 * or the actor is not a member right now, record the receipt from the note
 * row that this very attempt inserted, raise the notebook's revision, and
 * write the outbox row for the public `created` event.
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
  const personal = personalNotebookId(actor);
  const notebookId = input.notebookId ?? personal;
  const hash = await inputHash(OPERATION, input);
  const guard = noReceiptYet(actor.userId, OPERATION, input.commandId);

  const result = await commit(db, {
    actorId: actor.userId,
    operation: OPERATION,
    commandId: input.commandId,
    hash,
    statements: [
      ...(notebookId === personal
        ? ensurePersonalNotebook(db, actor, now)
        : []),
      sql`
        INSERT INTO note
          (id, notebook_id, title, body, archived, revision, last_event_id, created_at, updated_at)
        SELECT ${noteId}, ${notebookId}, ${input.title}, ${input.body}, 0, 1, ${eventId}, ${now}, ${now}
        WHERE ${guard}
          AND ${actorIsMember(notebookId, actor.userId)}`,
      receiptFromNote({
        actorId: actor.userId,
        operation: OPERATION,
        commandId: input.commandId,
        hash,
        noteId,
        eventId,
        now,
      }),
      bumpNotebook(noteId, eventId),
      outboxForNote({
        eventId,
        type: "dev.keel.notes.created.v1",
        actorId: actor.userId,
        noteId,
        now,
      }),
    ],
    // `commit` has already looked for a receipt, so the only thing that can
    // stop the insert now is that the actor is not a member of the notebook.
    diagnose: async () => {
      const [member] = await db.all<{ one: number }>(
        sql`SELECT 1 AS one WHERE ${actorIsMember(notebookId, actor.userId)}`,
      );
      if (member === undefined) {
        return "not_found";
      }
      throw new Error(
        "The guarded note insert wrote nothing and left no receipt.",
      );
    },
  });
  return result.ok
    ? { ok: true, receipt: result.receipt }
    : { ok: false, refusal: result.refusal };
}
