import type { ListTokensOutcome } from "@keel-notes/contracts/tokens";
import { and, desc, eq, isNull } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import type { TokensDeps } from "./deps.ts";
import { publicToken } from "./project.ts";
import { accessTokens } from "./schema.ts";

/** The actor's own tokens that are not revoked, newest first. Never their secrets. */
export async function listTokens(
  deps: TokensDeps,
  actor: Actor,
): Promise<ListTokensOutcome> {
  const rows = await deps.db
    .select()
    .from(accessTokens)
    .where(
      and(
        eq(accessTokens.userId, actor.userId),
        isNull(accessTokens.revokedAt),
      ),
    )
    .orderBy(desc(accessTokens.createdAt), desc(accessTokens.id));
  const now = deps.now();
  return {
    ok: true,
    tokens: { items: rows.map((row) => publicToken(row, now)) },
  };
}
