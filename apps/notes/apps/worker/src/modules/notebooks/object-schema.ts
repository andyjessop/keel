import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The tables inside one notebook's Durable Object. They are not the notebook's
 * data: notes and membership live in D1. These hold only the coordinator's own
 * decisions, the ones that must survive the object being evicted or restarted.
 *
 * A row here means "a revocation of this person has started and D1 has not
 * been checked since". Delivery is blocked while one exists. It is written
 * before the D1 commit and removed after the person's sockets are closed, so
 * an object that wakes with a row left over knows a revocation was cut short.
 */
export const revocationsInProgress = sqliteTable("revocation_in_progress", {
  userId: text("user_id").primaryKey(),
  startedAt: integer("started_at").notNull(),
});

/**
 * One person's revocation, written with the members revision D1 gave the
 * removal. It only ever restricts: a connection is refused unless D1 says the
 * person is a member now and the notebook's members revision is newer than
 * this one, which is what a later re-add produces. It never grants anything.
 */
export const revocations = sqliteTable("revocation", {
  userId: text("user_id").primaryKey(),
  membersRevision: integer("members_revision").notNull(),
  revokedAt: integer("revoked_at").notNull(),
});
