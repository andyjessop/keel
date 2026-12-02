import type { ActivityKind } from "@keel-notes/contracts/activity";
import {
  type PublicNoteEvent,
  publicNoteEvent,
} from "@keel-notes/contracts/notes";
import { and, asc, eq, gt, lte, sql } from "drizzle-orm";

import { type Database, runBatch, type Statement } from "../../database.ts";
import {
  eventOutbox,
  PermanentFailure,
  processedEvents,
} from "../events/public.ts";
import { activityCursors, activityEvents } from "./schema.ts";

export const CONSUMER = "activity";

/** Events applied by one batch. A bigger gap is worked off in several. */
export const APPLY_MAX = 100;

export type ApplyOutcome =
  /** The event was the next one: applied by itself. */
  | "applied"
  /** The event was beyond the next one the cursor could take, so the missing ones were applied first, from the outbox. */
  | "resynchronised"
  /** This exact event was handled before. Nothing was written. */
  | "duplicate"
  /** The notebook's cursor was already past this event, because a resync applied it. Recorded, nothing else written. */
  | "already-applied";

const KINDS: Record<PublicNoteEvent["type"], ActivityKind> = {
  "dev.keel.notes.created.v1": "created",
  "dev.keel.notes.renamed.v1": "renamed",
  "dev.keel.notes.archived.v1": "archived",
  "dev.keel.notes.attachment.added.v1": "attached",
};

/**
 * Applies one public note event to its notebook's activity, in revision order.
 *
 * The notebook's cursor holds the highest revision applied. What happens to an
 * event depends on where its revision falls:
 *
 * - This exact event is in `processed_event`: it is a redelivery, so nothing
 *   is written.
 * - Its revision is at or below the cursor: a resynchronisation already
 *   applied it. It is recorded as processed and nothing else is written.
 * - Otherwise the events above the cursor, up to and including this one, are
 *   read from the outbox in revision order and applied together. Normally
 *   that is this event alone. If the queue delivered a later event first, or
 *   an earlier message was lost, the ones in between are applied first and
 *   this is a resynchronisation. The consumer never applies a revision ahead
 *   of one it has not applied. A revision that no event holds (a member was
 *   added) simply leaves a hole in the numbers.
 *
 * Each batch is one D1 batch: the activity rows, a processed key for each
 * event, and the cursor, so the effect and its deduplication commit together
 * or not at all. Rows insert with `OR IGNORE` and the cursor only moves up,
 * so two consumers racing on one notebook cannot add a row twice or move the
 * cursor back.
 *
 * The outbox is the source of what happened; the delivered message says which
 * event to apply up to, and must match the outbox row it names, or it is
 * refused for good (`PermanentFailure`).
 */
export async function applyEvent(
  db: Database,
  event: PublicNoteEvent,
  now: () => number = Date.now,
): Promise<ApplyOutcome> {
  const key = and(
    eq(processedEvents.consumer, CONSUMER),
    eq(processedEvents.source, event.source),
    eq(processedEvents.eventId, event.id),
  );
  if (
    (await db.select().from(processedEvents).where(key).get()) !== undefined
  ) {
    // Only a counter changes: the same delivery again never adds an activity row.
    await db
      .update(processedEvents)
      .set({ repeats: sql`${processedEvents.repeats} + 1` })
      .where(key);
    return "duplicate";
  }

  const { notebookId, notebookRevision } = event.data;
  let cursor = await appliedRevision(db, notebookId);
  if (notebookRevision <= cursor) {
    await runBatch(db, [markProcessed(db, event.source, event.id, now())]);
    return "already-applied";
  }

  const own = await db
    .select({
      notebookId: eventOutbox.notebookId,
      revision: eventOutbox.revision,
    })
    .from(eventOutbox)
    .where(eq(eventOutbox.eventId, event.id))
    .get();
  if (
    own === undefined ||
    own.notebookId !== notebookId ||
    own.revision !== notebookRevision
  ) {
    throw new PermanentFailure(
      "The event does not match the outbox row it names.",
    );
  }

  let applied = 0;
  while (cursor < notebookRevision) {
    const rows = await db
      .select()
      .from(eventOutbox)
      .where(
        and(
          eq(eventOutbox.notebookId, notebookId),
          gt(eventOutbox.revision, cursor),
          lte(eventOutbox.revision, notebookRevision),
        ),
      )
      .orderBy(asc(eventOutbox.revision))
      .limit(APPLY_MAX);
    const last = rows.at(-1);
    if (last === undefined) {
      break;
    }
    const statements: Statement[] = [];
    for (const row of rows) {
      const stored = publicNoteEvent.safeParse(safeJson(row.payload));
      if (!stored.success) {
        throw new PermanentFailure(
          `The outbox row ${row.eventId} is not a valid event.`,
        );
      }
      statements.push(
        db
          .insert(activityEvents)
          .values({
            eventId: row.eventId,
            notebookId: row.notebookId,
            revision: row.revision,
            kind: KINDS[stored.data.type],
            noteId: row.subject,
            title: stored.data.data.title,
            actorId: row.actorId,
            occurredAt: row.occurredAt,
          })
          .onConflictDoNothing(),
        markProcessed(db, stored.data.source, row.eventId, now()),
      );
    }
    statements.push(raiseCursor(db, notebookId, last.revision));
    await runBatch(db, statements);
    cursor = last.revision;
    applied += rows.length;
  }
  return applied > 1 ? "resynchronised" : "applied";
}

async function appliedRevision(
  db: Database,
  notebookId: string,
): Promise<number> {
  const row = await db
    .select({ appliedRevision: activityCursors.appliedRevision })
    .from(activityCursors)
    .where(eq(activityCursors.notebookId, notebookId))
    .get();
  return row?.appliedRevision ?? 0;
}

function markProcessed(
  db: Database,
  source: string,
  eventId: string,
  now: number,
): Statement {
  return db
    .insert(processedEvents)
    .values({ consumer: CONSUMER, source, eventId, processedAt: now })
    .onConflictDoNothing();
}

/** Moves the cursor up to `revision`, never down. */
function raiseCursor(
  db: Database,
  notebookId: string,
  revision: number,
): Statement {
  return db
    .insert(activityCursors)
    .values({ notebookId, appliedRevision: revision })
    .onConflictDoUpdate({
      target: activityCursors.notebookId,
      set: {
        appliedRevision: sql`MAX(${activityCursors.appliedRevision}, ${revision})`,
      },
    });
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
