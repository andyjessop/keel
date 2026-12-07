import { TOKEN_AUDIENCE, TOKENS_MAX } from "@keel-notes/contracts/tokens";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createTestDatabase,
  insertUser,
  type TestDatabase,
} from "../../testing/database.ts";
import { user } from "../session/public.ts";
import { createToken } from "./create-token.ts";
import { systemDeps, type TokensDeps } from "./deps.ts";
import { listTokens } from "./list-tokens.ts";
import { resolveToken } from "./resolve-token.ts";
import { revokeToken } from "./revoke-token.ts";

/**
 * The token operations against a real D1, with a clock the test moves. The
 * Worker-level behaviour (HTTP, CSRF, the MCP endpoint) is in
 * `mcp.integration.test.ts`; this is what needs time, or a hundred rows.
 */
let database: TestDatabase;
let clock = Date.UTC(2026, 11, 1);
let deps: TokensDeps;

beforeAll(async () => {
  database = await createTestDatabase();
  deps = { ...systemDeps(database.db), now: () => clock };
});
afterAll(async () => {
  await database?.dispose();
});

const DAY = 24 * 60 * 60 * 1000;
let counter = 0;
async function actor(): Promise<{ userId: string; name: string }> {
  const userId = `person-${++counter}`;
  await insertUser(database.db, userId);
  return { userId, name: userId };
}
const make = (who: { userId: string; name: string }, days = 30) =>
  createToken(deps, who, {
    commandId: crypto.randomUUID(),
    name: "test",
    scopes: ["notes:read"],
    expiresInDays: days,
  });

describe("a token's life", () => {
  it("resolves to its owner while it is current, and stops at its expiry", async () => {
    const who = await actor();
    const made = await make(who, 2);
    if (!made.ok) {
      throw new Error("create refused");
    }
    const secret = made.token.token;

    expect(await resolveToken(deps, secret, TOKEN_AUDIENCE)).toMatchObject({
      actor: who,
      tokenId: made.token.id,
      scopes: ["notes:read"],
    });
    clock += 2 * DAY - 1;
    expect(await resolveToken(deps, secret, TOKEN_AUDIENCE)).toBeDefined();
    clock += 1;
    expect(await resolveToken(deps, secret, TOKEN_AUDIENCE)).toBeUndefined();

    // Expired is still listed, as expired, so its owner can see and revoke it.
    const listed = await listTokens(deps, who);
    expect(listed.tokens.items.map((item) => item.status)).toEqual(["expired"]);
  });

  it("stops resolving the moment it is revoked, and lists nothing after", async () => {
    const who = await actor();
    const made = await make(who);
    if (!made.ok) {
      throw new Error("create refused");
    }
    const secret = made.token.token;
    expect(await resolveToken(deps, secret, TOKEN_AUDIENCE)).toBeDefined();
    const revoked = await revokeToken(deps, who, {
      tokenId: made.token.id,
      commandId: crypto.randomUUID(),
    });
    expect(revoked.ok).toBe(true);
    expect(await resolveToken(deps, secret, TOKEN_AUDIENCE)).toBeUndefined();
    expect((await listTokens(deps, who)).tokens.items).toEqual([]);
  });

  it("refuses a secret for any other audience, and anything that isn't a secret", async () => {
    const who = await actor();
    const made = await make(who);
    if (!made.ok) {
      throw new Error("create refused");
    }
    expect(
      await resolveToken(deps, made.token.token, "/api/other" as never),
    ).toBeUndefined();
    for (const presented of ["", "x", `keel_pat_${"B".repeat(43)}`]) {
      expect(
        await resolveToken(deps, presented, TOKEN_AUDIENCE),
      ).toBeUndefined();
    }
  });

  it("goes with its owner when the account is deleted", async () => {
    const who = await actor();
    const made = await make(who);
    if (!made.ok) {
      throw new Error("create refused");
    }
    await database.db.delete(user).where(eq(user.id, who.userId));
    expect(
      await resolveToken(deps, made.token.token, TOKEN_AUDIENCE),
    ).toBeUndefined();
  });
});

describe("limits", () => {
  it("holds a person to the most tokens allowed, counting only unrevoked ones", async () => {
    const who = await actor();
    const first = await make(who);
    for (let held = 1; held < TOKENS_MAX; held++) {
      expect((await make(who)).ok).toBe(true);
    }
    expect(await make(who)).toEqual({
      ok: false,
      refusal: { code: "too_many_tokens" },
    });
    // Someone else is not held to this person's count.
    expect((await make(await actor())).ok).toBe(true);
    // Revoking one makes room for exactly one more.
    if (!first.ok) {
      throw new Error("create refused");
    }
    await revokeToken(deps, who, {
      tokenId: first.token.id,
      commandId: crypto.randomUUID(),
    });
    expect((await make(who)).ok).toBe(true);
    expect((await make(who)).ok).toBe(false);
  }, 60_000);

  it("won't use one command id twice, even across people, and never reveals whose it was", async () => {
    const one = await actor();
    const two = await actor();
    const commandId = crypto.randomUUID();
    const input = {
      commandId,
      name: "same",
      scopes: ["notes:read" as const],
      expiresInDays: 1,
    };
    expect((await createToken(deps, one, input)).ok).toBe(true);
    const again = await createToken(deps, one, input);
    const other = await createToken(deps, two, input);
    expect(again).toEqual({
      ok: false,
      refusal: { code: "command_id_reused" },
    });
    expect(other).toEqual(again);
    expect((await listTokens(deps, two)).tokens.items).toEqual([]);
  });
});
