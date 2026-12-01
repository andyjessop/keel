import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * The transactional outbox. A row is written in the same D1 batch as the
 * change it announces, guarded the same way the change's receipt is, so a
 * write that matched nothing, a refusal and a replay never leave one. The
 * row holds the public CloudEvent exactly as it will be published, and keeps
 * the facts the event must not carry (who did it) beside it.
 *
 * Delivery state lives on the same row. `pending` rows are claimed by the
 * dispatcher for a lease (`claimed_until`), sent to the queue and then marked
 * `sent`. A dispatcher that stops after sending leaves a claimed row; the
 * lease runs out and the row is sent again, which is why consumers must
 * tolerate a duplicate. A row that has been tried `MAX_ATTEMPTS` times becomes
 * `failed` and stays there with its `last_error` for an operator.
 */
export const eventOutbox = sqliteTable(
  "event_outbox",
  {
    /** The CloudEvent id, which is also the commit's event id. */
    eventId: text("event_id").primaryKey(),
    type: text("type").notNull(),
    notebookId: text("notebook_id").notNull(),
    /** The note the event is about (the CloudEvent subject). */
    subject: text("subject").notNull(),
    /** The notebook's revision this commit produced. Orders one notebook's events. */
    revision: integer("revision").notNull(),
    /** Who made the change. Internal: the public event does not carry it. */
    actorId: text("actor_id").notNull(),
    /** The public CloudEvent as JSON, validated by the contract when it is read. */
    payload: text("payload").notNull(),
    occurredAt: integer("occurred_at").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: integer("next_attempt_at").notNull(),
    /** Identifies the claim that currently owns the row, so a stale one cannot mark it sent. */
    claimToken: text("claim_token"),
    claimedUntil: integer("claimed_until"),
    sentAt: integer("sent_at"),
    lastError: text("last_error"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    // One event per notebook revision. A membership change raises the
    // revision too, but writes no event, so revisions of events may skip.
    uniqueIndex("event_outbox_notebook_revision_idx").on(
      table.notebookId,
      table.revision,
    ),
    index("event_outbox_due_idx").on(table.status, table.nextAttemptAt),
    check(
      "event_outbox_status",
      sql`${table.status} IN ('pending', 'sent', 'failed')`,
    ),
  ],
);

/**
 * What a consumer has already done, keyed by the consumer, the event's
 * source and its id. It is written in the same D1 batch as the consumer's
 * effect, so a redelivery finds the key and does nothing, and a crash
 * between the effect and the acknowledgement cannot repeat the effect.
 */
export const processedEvents = sqliteTable(
  "processed_event",
  {
    consumer: text("consumer").notNull(),
    source: text("source").notNull(),
    eventId: text("event_id").notNull(),
    processedAt: integer("processed_at").notNull(),
    /** How many times the same event was delivered again after it was handled. Operators read it; nothing branches on it. */
    repeats: integer("repeats").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.consumer, table.source, table.eventId] }),
  ],
);

/**
 * Deliveries a consumer refused to act on, kept where an operator can read
 * them: malformed bodies, events the outbox never wrote, and messages that
 * failed on every attempt. Quarantining acknowledges the message, so one bad
 * delivery never holds up the others. The original body is stored so it can
 * be sent again, with its identity, once the cause is fixed.
 */
export const eventQuarantine = sqliteTable("event_quarantine", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** The consumer that gave up, or null when the message failed before any consumer saw it. */
  consumer: text("consumer"),
  /** The event id, when the body was readable enough to have one. */
  eventId: text("event_id"),
  reason: text("reason").notNull(),
  /** The delivery as received, cut to 8 KiB. */
  body: text("body").notNull(),
  attempts: integer("attempts").notNull(),
  quarantinedAt: integer("quarantined_at").notNull(),
});
