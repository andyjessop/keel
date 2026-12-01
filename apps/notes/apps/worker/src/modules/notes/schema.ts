import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

import { user } from "../session/public.ts";

/**
 * A notebook is the unit of access. Today every person has one personal
 * notebook and is its only member. Sharing later means adding member rows;
 * no operation changes, because every access check asks "is the actor a
 * member of the notebook this note belongs to".
 */
export const notebooks = sqliteTable("notebook", {
  id: text("id").primaryKey(),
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
    check("notebook_member_role", sql`${table.role} IN ('owner')`),
  ],
);

export const notes = sqliteTable(
  "note",
  {
    id: text("id").primaryKey(),
    notebookId: text("notebook_id")
      .notNull()
      .references(() => notebooks.id),
    title: text("title").notNull(),
    body: text("body").notNull(),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    revision: integer("revision").notNull(),
    /**
     * The event id of the write that produced the current revision. A
     * receipt is inserted only `WHERE note.last_event_id = <this attempt's
     * event id>`, which is how a write that matched no rows cannot leave a
     * success receipt behind.
     */
    lastEventId: text("last_event_id").notNull(),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull(),
  },
  (table) => [
    // Equality columns first, then the order the list pages by.
    index("note_list_idx").on(
      table.notebookId,
      table.archived,
      table.updatedAt,
      table.id,
    ),
    check("note_revision", sql`${table.revision} >= 0`),
    check("note_title_length", sql`length(${table.title}) BETWEEN 1 AND 200`),
    check("note_body_length", sql`length(${table.body}) <= 20000`),
  ],
);

/**
 * What one command did, keyed by who sent it, which operation it was and its
 * command id. A retry with the same key finds this row instead of writing again.
 */
export const commandReceipts = sqliteTable(
  "command_receipt",
  {
    actorId: text("actor_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    operation: text("operation").notNull(),
    commandId: text("command_id").notNull(),
    /** SHA-256 of the canonical validated input, without the command id. */
    inputHash: text("input_hash").notNull(),
    noteId: text("note_id")
      .notNull()
      .references(() => notes.id),
    eventId: text("event_id").notNull(),
    revision: integer("revision").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.actorId, table.operation, table.commandId] }),
  ],
);
