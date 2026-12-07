import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

import { user } from "../session/public.ts";

/**
 * Personal access tokens: a credential a signed-in person hands to a program
 * (an MCP client) so it can act as them, for a limited time and a limited set
 * of things.
 *
 * The secret itself is never stored. `token_hash` is the SHA-256 of it, which
 * is enough to recognise a token that is presented and useless to anyone who
 * reads the table. The secret has 256 bits of randomness, so a fast hash is
 * safe here in a way it would not be for a password. `hint` is its last four
 * characters, so a person can tell two tokens apart in a list.
 *
 * `id` is the command id of the request that created the token, which makes
 * a repeated create a conflict on the primary key rather than a second token.
 * `scopes` is space separated, as in OAuth. `audience` says which endpoint
 * accepts the token. A revoked token keeps its row, with `revoked_at` set, so
 * that revoking it twice answers with the same time.
 */
export const accessTokens = sqliteTable(
  "access_token",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    hint: text("hint").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    scopes: text("scopes").notNull(),
    audience: text("audience").notNull(),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    revokedAt: integer("revoked_at"),
  },
  (table) => [
    index("access_token_user_idx").on(table.userId, table.createdAt),
    check("access_token_audience", sql`${table.audience} IN ('/api/mcp')`),
    check("access_token_expiry", sql`${table.expiresAt} > ${table.createdAt}`),
  ],
);
