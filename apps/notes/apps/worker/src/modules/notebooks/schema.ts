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

import { user } from "../session/public.ts";

/**
 * A notebook is the unit of access and the unit of ordering. Everyone has a
 * personal notebook, created the first time it is needed. An owner can add
 * other accounts to it as members.
 *
 * `revision` is the notebook's watermark. Every committed change to one of
 * its notes or to its membership raises it by one, in the same D1 batch as
 * the change. A reader (the live publisher, later) can compare it with the
 * last value it saw. `members_revision` rises only with membership changes,
 * and is what an owner's share or remove command is checked against, so a
 * teammate's edit never makes an owner's request stale. `last_event_id` is the
 * event id of the latest membership change: a membership receipt is written
 * only WHERE that matches its own attempt, the same trick a note uses.
 */
export const notebooks = sqliteTable("notebook", {
  id: text("id").primaryKey(),
  name: text("name").notNull().default(""),
  revision: integer("revision").notNull().default(0),
  membersRevision: integer("members_revision").notNull().default(0),
  lastEventId: text("last_event_id").notNull().default(""),
  createdAt: integer("created_at").notNull(),
});

export const notebookMembers = sqliteTable(
  "notebook_member",
  {
    notebookId: text("notebook_id")
      .notNull()
      .references(() => notebooks.id),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.notebookId, table.userId] }),
    index("notebook_member_user_idx").on(table.userId),
    // One owner per notebook, enforced by the database.
    uniqueIndex("notebook_member_owner_idx")
      .on(table.notebookId)
      .where(sql`${table.role} = 'owner'`),
    check("notebook_member_role", sql`${table.role} IN ('owner', 'member')`),
  ],
);

/**
 * What one membership command did, keyed by who sent it, which operation it
 * was and its command id. The same idea as a note's receipt, for commands
 * that have no note.
 */
export const notebookReceipts = sqliteTable(
  "notebook_command_receipt",
  {
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    operation: text("operation").notNull(),
    commandId: text("command_id").notNull(),
    /** SHA-256 of the canonical validated input, without the command id. */
    inputHash: text("input_hash").notNull(),
    notebookId: text("notebook_id")
      .notNull()
      .references(() => notebooks.id),
    eventId: text("event_id").notNull(),
    revision: integer("revision").notNull(),
    membersRevision: integer("members_revision").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.actorId, table.operation, table.commandId] }),
  ],
);
