import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

import { notes } from "../notes/public.ts";
import { user } from "../session/public.ts";

/**
 * An attachment's permission, reservation and readiness. The bytes are in R2
 * under a key derived from `id` alone, so a file name never decides where
 * anything is kept.
 *
 * `status` is the whole lifecycle:
 *
 * - `reserved`: room was claimed for these bytes (`size` and `sha256` are what
 *   they must turn out to be) until `expires_at`. Nothing may read it yet.
 * - `ready`: the stored object was checked against the reservation and the
 *   row was changed in the same batch that raised the notebook's revision and
 *   wrote the outbox event. The only status a member can list or download.
 * - `expired`: the sweep has taken a reservation that ran out. Its object is
 *   deleted before the row is, so a sweep that stops half way is finished by
 *   the next one. Nothing else ever sets it, and a ready row is never changed
 *   to it.
 *
 * `last_event_id` is the event id of the latest write to the row. The
 * finalise receipt, the notebook's revision bump and the outbox row are
 * written only WHERE that matches their own attempt, which is how a write
 * that changed nothing can't leave a receipt or an event behind.
 */
export const attachments = sqliteTable(
  "attachment",
  {
    id: text("id").primaryKey(),
    noteId: text("note_id")
      .notNull()
      .references(() => notes.id),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256").notNull(),
    status: text("status").notNull(),
    /** The person who reserved it. Only they may upload and finalise. */
    uploaderId: text("uploader_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    lastEventId: text("last_event_id").notNull(),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull(),
    readyAt: integer("ready_at"),
  },
  (table) => [
    index("attachment_note_idx").on(table.noteId, table.status, table.readyAt),
    // The sweep reads `status = reserved AND expires_at <= now`.
    index("attachment_expiry_idx").on(table.status, table.expiresAt),
    check(
      "attachment_status",
      sql`${table.status} IN ('reserved', 'ready', 'expired')`,
    ),
    // The upper bound is the operation's to refuse (`too_large`), so raising it needs no migration.
    check("attachment_size", sql`${table.size} >= 1`),
    check("attachment_sha256", sql`length(${table.sha256}) = 64`),
    check(
      "attachment_ready_at",
      sql`(${table.status} = 'ready') = (${table.readyAt} IS NOT NULL)`,
    ),
  ],
);

/**
 * What a reserve or finalise command did, keyed by who sent it, which
 * operation it was and its command id. Notes' own receipt table can't hold
 * these: it names a note revision, and a reservation has none. A finalise
 * receipt carries the event id and notebook revision its commit produced;
 * a reserve receipt carries neither. It has no foreign key to the attachment,
 * because the sweep deletes an expired attachment and the receipt of the
 * command that made it is kept (a replay then says the reservation is gone).
 */
export const attachmentReceipts = sqliteTable(
  "attachment_receipt",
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
    attachmentId: text("attachment_id").notNull(),
    eventId: text("event_id"),
    revision: integer("revision"),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.actorId, table.operation, table.commandId] }),
  ],
);
