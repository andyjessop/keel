import type { NoteEventType } from "@keel-notes/contracts/notes";
import type { SQL } from "drizzle-orm";
import { and, eq, sql } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import { type Committed, commit, type WriteRefusalCode } from "./commit.ts";
import type { NotesDeps } from "./deps.ts";
import { outboxForNote } from "./events.ts";
import {
  bumpNotebook,
  inActorsNotebook,
  inputHash,
  noReceiptYet,
  type Operation,
  receiptFromNote,
} from "./receipts.ts";
import { notes } from "./schema.ts";

interface Change {
  operation: Operation;
  commandId: string;
  noteId: string;
  expectedRevision: number;
  /** The input as validated, for the replay hash. */
  input: Record<string, unknown>;
  /** The public event this change announces. */
  eventType: NoteEventType;
  /** The columns this operation changes, besides revision and timestamps. */
  set: Partial<Pick<typeof notes.$inferInsert, "title" | "archived">>;
}

/**
 * The shared shape of an edit to an existing note: a guarded update against
 * the expected revision, followed by a receipt that exists only if that
 * update changed a row.
 *
 * The update's WHERE clause is the authority. It requires, in one statement,
 * that the note is the actor's, is not archived, is at exactly the revision
 * the caller saw, and that this command has not already committed.
 */
export async function changeNote(
  deps: NotesDeps,
  actor: Actor,
  change: Change,
): Promise<Committed> {
  const { db } = deps;
  const now = deps.now();
  const eventId = deps.newEventId();
  const hash = await inputHash(change.operation, change.input);
  const guards: SQL[] = [
    eq(notes.id, change.noteId),
    eq(notes.revision, change.expectedRevision),
    eq(notes.archived, false),
    inActorsNotebook(actor.userId),
    noReceiptYet(actor.userId, change.operation, change.commandId),
  ];

  return commit(db, {
    actorId: actor.userId,
    operation: change.operation,
    commandId: change.commandId,
    hash,
    statements: [
      db
        .update(notes)
        .set({
          ...change.set,
          revision: sql`${notes.revision} + 1`,
          updatedAt: now,
          lastEventId: eventId,
        })
        .where(and(...guards)),
      receiptFromNote({
        actorId: actor.userId,
        operation: change.operation,
        commandId: change.commandId,
        hash,
        noteId: change.noteId,
        eventId,
        now,
      }),
      bumpNotebook(change.noteId, eventId),
      outboxForNote({
        eventId,
        type: change.eventType,
        actorId: actor.userId,
        noteId: change.noteId,
        now,
      }),
    ],
    diagnose: () => diagnose(deps, actor, change),
  });
}

/** Why a guarded update matched nothing, judged from the note as it is now. */
async function diagnose(
  deps: NotesDeps,
  actor: Actor,
  change: Change,
): Promise<WriteRefusalCode> {
  const row = await deps.db
    .select({ archived: notes.archived, revision: notes.revision })
    .from(notes)
    .where(and(eq(notes.id, change.noteId), inActorsNotebook(actor.userId)))
    .get();
  if (!row) {
    return "not_found";
  }
  if (row.archived) {
    return "note_archived";
  }
  return "revision_conflict";
}
