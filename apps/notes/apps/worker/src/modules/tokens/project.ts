import type { AccessToken } from "@keel-notes/contracts/tokens";
import { tokenAudience, tokenScopes } from "@keel-notes/contracts/tokens";

import type { accessTokens } from "./schema.ts";

/** A stored token as its owner may see it: no hash, and the status worked out at `now`. */
export function publicToken(
  row: typeof accessTokens.$inferSelect,
  now: number,
): AccessToken {
  return {
    id: row.id,
    name: row.name,
    hint: row.hint,
    scopes: tokenScopes.parse(row.scopes.split(" ")),
    audience: tokenAudience.parse(row.audience),
    createdAt: new Date(row.createdAt).toISOString(),
    expiresAt: new Date(row.expiresAt).toISOString(),
    status: row.expiresAt > now ? "active" : "expired",
  };
}
