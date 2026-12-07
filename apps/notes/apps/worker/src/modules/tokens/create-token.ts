import {
  type CreateTokenInput,
  type CreateTokenOutcome,
  TOKEN_AUDIENCE,
  TOKENS_MAX,
} from "@keel-notes/contracts/tokens";
import { eq, sql } from "drizzle-orm";

import type { Actor } from "../session/public.ts";
import type { TokensDeps } from "./deps.ts";
import { publicToken } from "./project.ts";
import { accessTokens } from "./schema.ts";
import { hashSecret } from "./secret.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Creates a token for the actor and returns it with its secret, the only
 * time the secret exists outside the caller's hands.
 *
 * The command id is the token's id, so the insert is the idempotency check: a
 * retry of a create that committed matches nothing here and is refused as
 * `command_id_reused`, because the secret can't be shown a second time. The
 * limit on how many tokens a person may hold is inside the same statement, so
 * two creates racing at the limit cannot both succeed.
 */
export async function createToken(
  deps: TokensDeps,
  actor: Actor,
  input: CreateTokenInput,
): Promise<CreateTokenOutcome> {
  const secret = deps.newSecret();
  const hash = await hashSecret(secret);
  if (hash === undefined) {
    throw new Error("The generated token secret is malformed.");
  }
  const now = deps.now();
  const expiresAt = now + input.expiresInDays * DAY_MS;
  const row = {
    id: input.commandId,
    userId: actor.userId,
    name: input.name,
    hint: secret.slice(-4),
    tokenHash: hash,
    scopes: input.scopes.join(" "),
    audience: TOKEN_AUDIENCE,
    createdAt: now,
    expiresAt,
    revokedAt: null,
  };
  const result = await deps.db.run(sql`
    INSERT INTO ${accessTokens}
      (id, user_id, name, hint, token_hash, scopes, audience, created_at, expires_at, revoked_at)
    SELECT ${row.id}, ${row.userId}, ${row.name}, ${row.hint}, ${row.tokenHash}, ${row.scopes},
           ${row.audience}, ${row.createdAt}, ${row.expiresAt}, NULL
    WHERE NOT EXISTS (SELECT 1 FROM ${accessTokens} WHERE ${accessTokens.id} = ${row.id})
      AND (SELECT COUNT(*) FROM ${accessTokens}
           WHERE ${accessTokens.userId} = ${actor.userId} AND ${accessTokens.revokedAt} IS NULL) < ${TOKENS_MAX}`);
  if (result.meta.changes === 0) {
    const existing = await deps.db
      .select({ id: accessTokens.id })
      .from(accessTokens)
      .where(eq(accessTokens.id, input.commandId))
      .get();
    return {
      ok: false,
      refusal: {
        code: existing === undefined ? "too_many_tokens" : "command_id_reused",
      },
    };
  }
  return {
    ok: true,
    token: {
      ...publicToken({ ...row, revokedAt: null }, now),
      token: secret,
    },
  };
}
