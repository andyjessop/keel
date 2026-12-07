import type {
  RevokeTokenInput,
  RevokeTokenOutcome,
} from "@keel-notes/contracts/tokens";
import { and, eq, sql } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import type { TokensDeps } from "./deps.ts";
import { accessTokens } from "./schema.ts";

/**
 * Revokes one of the actor's tokens. The next request that presents it is
 * refused, because every request looks the token up. A token that belongs to
 * someone else answers exactly as one that doesn't exist. Revoking one that
 * is already revoked keeps its first revocation time, so a retry gets the
 * same answer.
 */
export async function revokeToken(
  deps: TokensDeps,
  actor: Actor,
  input: RevokeTokenInput,
): Promise<RevokeTokenOutcome> {
  const row = await deps.db
    .update(accessTokens)
    .set({ revokedAt: sql`COALESCE(${accessTokens.revokedAt}, ${deps.now()})` })
    .where(
      and(
        eq(accessTokens.id, input.tokenId),
        eq(accessTokens.userId, actor.userId),
      ),
    )
    .returning({ revokedAt: accessTokens.revokedAt })
    .get();
  if (row?.revokedAt == null) {
    return { ok: false, refusal: { code: "not_found" } };
  }
  return {
    ok: true,
    revocation: {
      id: input.tokenId,
      revokedAt: new Date(row.revokedAt).toISOString(),
    },
  };
}
