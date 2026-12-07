import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * A sign-in waiting for a person's answer, in the shape Better Auth's device
 * authorisation plugin reads and writes. Keep names and column meanings as it
 * defines them. A row goes when the program collects its answer.
 */
export const deviceCode = sqliteTable("device_code", {
  id: text("id").primaryKey(),
  deviceCode: text("device_code").notNull().unique(),
  userCode: text("user_code").notNull().unique(),
  /** Who looked the code up. Only they may approve or deny it. */
  userId: text("user_id"),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  status: text("status").notNull(),
  lastPolledAt: integer("last_polled_at", { mode: "timestamp_ms" }),
  pollingInterval: integer("polling_interval"),
  clientId: text("client_id"),
  scope: text("scope"),
});
