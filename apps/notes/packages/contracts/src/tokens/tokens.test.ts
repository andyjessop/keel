import { describe, expect, it } from "vitest";

import {
  accessToken,
  createdAccessToken,
  createTokenFromHttp,
  createTokenInput,
  createTokenOutcome,
  revokeTokenFromHttp,
  tokenScopes,
  tokenSecret,
} from "./public.ts";

const commandId = "6f1c7a52-2b9e-4f59-9a39-3f0f0d9a5c11";
const headers = { "x-csrf-token": "t", "idempotency-key": commandId };
const summary = {
  id: commandId,
  name: "Desk",
  hint: "wxyz",
  scopes: ["notes:read"],
  audience: "/api/mcp",
  createdAt: "2026-12-01T10:00:00.000Z",
  expiresAt: "2027-01-01T10:00:00.000Z",
  status: "active",
};
const secret = `keel_pat_${"A".repeat(43)}`;

describe("access tokens", () => {
  it("lists a token without its secret, and refuses a member that would leak one", () => {
    expect(accessToken.safeParse(summary).success).toBe(true);
    expect(accessToken.safeParse({ ...summary, token: secret }).success).toBe(
      false,
    );
    expect(accessToken.safeParse({ ...summary, tokenHash: "ab" }).success).toBe(
      false,
    );
  });

  it("returns the secret only in the shape a create returns", () => {
    expect(
      createdAccessToken.safeParse({ ...summary, token: secret }).success,
    ).toBe(true);
    for (const token of ["keel_pat_short", `other_${"A".repeat(43)}`, ""]) {
      expect(tokenSecret.safeParse(token).success).toBe(false);
    }
  });

  it("holds one or two scopes, each once, from a closed list", () => {
    expect(tokenScopes.safeParse(["notes:read", "notes:write"]).success).toBe(
      true,
    );
    for (const bad of [[], ["notes:admin"], ["notes:read", "notes:read"]]) {
      expect(tokenScopes.safeParse(bad).success).toBe(false);
    }
  });

  it("builds the create and revoke commands from the headers, path and body", () => {
    expect(
      createTokenFromHttp(headers, {
        name: "Desk",
        scopes: ["notes:read"],
        expiresInDays: 30,
      }),
    ).toEqual({
      commandId,
      name: "Desk",
      scopes: ["notes:read"],
      expiresInDays: 30,
    });
    expect(revokeTokenFromHttp({ tokenId: commandId }, headers)).toEqual({
      tokenId: commandId,
      commandId,
    });
  });

  it("bounds a token's lifetime and name", () => {
    const input = {
      commandId,
      name: "Desk",
      scopes: ["notes:read"],
      expiresInDays: 30,
    };
    expect(createTokenInput.safeParse(input).success).toBe(true);
    for (const bad of [
      { ...input, expiresInDays: 0 },
      { ...input, expiresInDays: 366 },
      { ...input, name: "" },
      { ...input, name: "x".repeat(81) },
    ]) {
      expect(createTokenInput.safeParse(bad).success).toBe(false);
    }
  });

  it("names the refusals a create can have", () => {
    for (const code of ["command_id_reused", "too_many_tokens"]) {
      expect(
        createTokenOutcome.safeParse({ ok: false, refusal: { code } }).success,
      ).toBe(true);
    }
    expect(
      createTokenOutcome.safeParse({
        ok: false,
        refusal: { code: "not_found" },
      }).success,
    ).toBe(false);
  });
});
