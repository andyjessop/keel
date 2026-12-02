import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * One line of a notebook's activity, the business effect of a public note
 * event. `event_id` is the primary key, so applying the same event twice
 * writes one row, whichever path applied it. The title is the one the event
 * carried; the actor's name is joined from the user at read time.
 */
export const activityEvents = sqliteTable(
  "activity_event",
  {
    eventId: text("event_id").primaryKey(),
    notebookId: text("notebook_id").notNull(),
    /** The notebook revision of the event. One event per revision. */
    revision: integer("revision").notNull(),
    kind: text("kind").notNull(),
    noteId: text("note_id").notNull(),
    title: text("title").notNull(),
    actorId: text("actor_id").notNull(),
    occurredAt: integer("occurred_at").notNull(),
  },
  (table) => [
    uniqueIndex("activity_event_notebook_revision_idx").on(
      table.notebookId,
      table.revision,
    ),
  ],
);

/**
 * How far the activity of each notebook has been applied: the highest event
 * revision. The activity consumer applies events in revision order, and a
 * revision that is not the next one it can know of is resolved by rereading
 * the outbox, never by applying out of order.
 */
export const activityCursors = sqliteTable("activity_cursor", {
  notebookId: text("notebook_id").primaryKey(),
  appliedRevision: integer("applied_revision").notNull(),
});
