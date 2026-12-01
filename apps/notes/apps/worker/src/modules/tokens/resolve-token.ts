import {
  type TOKEN_AUDIENCE,
  type TokenScope,
  tokenScopes,
} from "@keel-notes/contracts/tokens";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Actor } from "../session/public.ts";
import { user } from "../session/public.ts";
import type { TokensDeps } from "./deps.ts";
import { accessTokens } from "./schema.ts";
import { hashSecret } from "./secret.ts";

/** Who a token speaks for and what it may do. Resolved from the database on every request. */
export interface TokenCaller {
  actor: Actor;
  tokenId: string;
  scopes: readonly TokenScope[];
}

/**
 * Looks up a presented token for one audience. It is found only while it is
 * not revoked and has not expired, and only while its owner still exists, all
 * decided in the one query, so revoking a token or deleting an account takes
 * effect on the very next request. Anything that isn't a current token for
 * this audience returns undefined, and the caller can't tell which reason.
 */
export async function resolveToken(
  deps: TokensDeps,
  presented: string,
  audience: typeof TOKEN_AUDIENCE,
): Promise<TokenCaller | undefined> {
  const hash = await hashSecret(presented);
  if (hash === undefined) {
    return undefined;
  }
  const row = await deps.db
    .select({
      tokenId: accessTokens.id,
      scopes: accessTokens.scopes,
      userId: user.id,
      name: user.name,
    })
    .from(accessTokens)
    .innerJoin(user, eq(user.id, accessTokens.userId))
    .where(
      and(
        eq(accessTokens.tokenHash, hash),
        eq(accessTokens.audience, audience),
        isNull(accessTokens.revokedAt),
        gt(accessTokens.expiresAt, deps.now()),
      ),
    )
    .get();
  if (row === undefined) {
    return undefined;
  }
  return {
    actor: { userId: row.userId, name: row.name },
    tokenId: row.tokenId,
    scopes: tokenScopes.parse(row.scopes.split(" ")),
  };
}
