import { z } from "zod";
import { commandId } from "../notes/model.ts";
import {
  accessTokenList,
  createdAccessToken,
  revocation,
  tokenExpiryDays,
  tokenId,
  tokenName,
  tokenScopes,
} from "./model.ts";

/** The most tokens one person may hold at once, so the list is bounded. */
export const TOKENS_MAX = 100;

export const listTokensInput = z.strictObject({});
/**
 * `commandId` becomes the token's id. A person who retries a create after a
 * lost answer therefore cannot end up with two tokens, and cannot be shown the
 * secret twice: the retry is refused as `command_id_reused`.
 */
export const createTokenInput = z.strictObject({
  commandId,
  name: tokenName,
  scopes: tokenScopes,
  expiresInDays: tokenExpiryDays,
});
export const revokeTokenInput = z.strictObject({ tokenId, commandId });

export const tokenRefusalCode = z.enum([
  "not_found",
  "command_id_reused",
  "too_many_tokens",
]);
const createRefusal = z.strictObject({
  code: tokenRefusalCode.extract(["command_id_reused", "too_many_tokens"]),
});
const revokeRefusal = z.strictObject({
  code: tokenRefusalCode.extract(["not_found"]),
});

export const listTokensOutcome = z.strictObject({
  ok: z.literal(true),
  tokens: accessTokenList,
});
export const createTokenOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), token: createdAccessToken }),
  z.strictObject({
    ok: z.literal(false),
    refusal: createRefusal,
  }),
]);
export const revokeTokenOutcome = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), revocation }),
  z.strictObject({ ok: z.literal(false), refusal: revokeRefusal }),
]);

export type ListTokensInput = z.infer<typeof listTokensInput>;
export type CreateTokenInput = z.infer<typeof createTokenInput>;
export type RevokeTokenInput = z.infer<typeof revokeTokenInput>;
export type ListTokensOutcome = z.infer<typeof listTokensOutcome>;
export type CreateTokenOutcome = z.infer<typeof createTokenOutcome>;
export type RevokeTokenOutcome = z.infer<typeof revokeTokenOutcome>;
