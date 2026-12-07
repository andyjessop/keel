import { z } from "zod";

/**
 * What a personal access token may be used for. A token holds at least one.
 * `notes:write` does not include `notes:read`: a token that may rename notes
 * and not read them is allowed, though not useful, so the two are chosen
 * together by whoever creates it.
 */
export const tokenScope = z.enum(["notes:read", "notes:write"]);
/** Where a token is accepted. The only audience today is the MCP endpoint. */
export const TOKEN_AUDIENCE = "/api/mcp";
export const tokenAudience = z.literal(TOKEN_AUDIENCE);

/** The id of a token, which is the command id of the request that created it. */
export const tokenId = z.uuid();
export const tokenName = z.string().trim().min(1).max(80);
export const TOKEN_EXPIRY_DAYS_MAX = 365;
export const tokenExpiryDays = z.int().min(1).max(TOKEN_EXPIRY_DAYS_MAX);
export const tokenScopes = z
  .array(tokenScope)
  .min(1)
  .max(tokenScope.options.length)
  .refine((scopes) => new Set(scopes).size === scopes.length, {
    message: "Each scope may be listed once.",
  });

/** The one prefix every token starts with, so a leaked one is easy to recognise. */
export const TOKEN_PREFIX = "keel_pat_";
/** The secret itself: shown once, when the token is created, and never again. */
export const tokenSecret = z.string().regex(/^keel_pat_[A-Za-z0-9_-]{43}$/);

const instant = z.iso.datetime({ precision: 3 });

/**
 * A token as its owner lists it. There is no secret here, only the last four
 * characters of it (`hint`), so a person can tell two tokens apart.
 */
export const accessToken = z.strictObject({
  id: tokenId,
  name: tokenName,
  hint: z.string().length(4),
  scopes: tokenScopes,
  audience: tokenAudience,
  createdAt: instant,
  expiresAt: instant,
  /** `expired` once `expiresAt` has passed. A revoked token is not listed at all. */
  status: z.enum(["active", "expired"]),
});

/** What creating a token returns: the listing, plus the secret this one time. */
export const createdAccessToken = accessToken.extend({ token: tokenSecret });

export const accessTokenList = z.strictObject({
  items: z.array(accessToken).max(100),
});

/** What revoking a token returns. Revoking one that is already revoked returns the same time again. */
export const revocation = z.strictObject({ id: tokenId, revokedAt: instant });

export type TokenScope = z.infer<typeof tokenScope>;
export type AccessToken = z.infer<typeof accessToken>;
export type CreatedAccessToken = z.infer<typeof createdAccessToken>;
export type AccessTokenList = z.infer<typeof accessTokenList>;
export type Revocation = z.infer<typeof revocation>;
