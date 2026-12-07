import { describe, expect, it, onTestFinished } from "vitest";

import { selectRouteResolution } from "../../requirements.ts";
import { router } from "../../router.ts";
import { problem, session } from "../../test/fixtures.ts";
import { createAppTestHarness } from "../../test/harness.ts";
import { signOut } from "../session/public.ts";
import {
  selectTokenIds,
  selectTokensLoadError,
  selectTokensStatus,
} from "./redux/catalogue.ts";
import {
  revealDismissed,
  selectRevealedToken,
  tokenForm,
  tokenFormTarget,
} from "./redux/creation.ts";
import {
  revokeToken,
  selectIsRevoking,
  selectRevokeError,
} from "./redux/revocation.ts";

const SECRET = `keel_pat_${"Q".repeat(43)}`;
const desk = {
  id: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a10",
  name: "Desk",
  hint: "QQQQ",
  scopes: ["notes:read", "notes:write"],
  audience: "/api/mcp",
  createdAt: "2026-12-01T10:00:00.000Z",
  expiresAt: "2026-12-31T10:00:00.000Z",
  status: "active",
};
const laptop = {
  ...desk,
  id: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a11",
  name: "Laptop",
  scopes: ["notes:read"],
  hint: "WXYZ",
};
const list = (...items: object[]) => ({ items });

function harness() {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
  return app;
}

/** The access tokens page, signed in, with the list the server holds. */
async function onTokens(...items: object[]) {
  const app = harness();
  app.http.get("/api/access-tokens").reply(200, list(...items));
  await app.navigate("accessTokens");
  await app.expectState((state) => {
    expect(selectRouteResolution(state)).toEqual({ status: "ready" });
    expect(selectTokensStatus(state)).toBe("ready");
  });
  return app;
}

function fill(
  app: Awaited<ReturnType<typeof onTokens>>,
  values: { name: string; access?: "read" | "write"; days?: string },
) {
  app.dispatch(tokenForm.actions.fieldChanged("name", values.name));
  if (values.access) {
    app.dispatch(tokenForm.actions.fieldChanged("access", values.access));
  }
  if (values.days) {
    app.dispatch(tokenForm.actions.fieldChanged("days", values.days));
  }
}

/** A reply that records the idempotency key and request body it arrived with. */
function record(
  seen: Array<{ key: string; body: unknown }>,
  reply: () => Promise<[number, object]>,
) {
  return function (
    this: { req: { headers: Record<string, string> } },
    _path: string,
    body: unknown,
  ) {
    seen.push({ key: this.req.headers["idempotency-key"] ?? "", body });
    return reply();
  };
}

describe("the access tokens page", () => {
  it("lists my tokens, newest first, and sends a signed-out person to sign in", async () => {
    const app = await onTokens(laptop, desk);
    expect(selectTokenIds(app.getState())).toEqual([laptop.id, desk.id]);

    const out = createAppTestHarness();
    onTestFinished(() => out.dispose());
    out.http
      .get("/api/session")
      .reply(...problem(401, "unauthenticated", "Sign in to continue."));
    out.http
      .get("/api/access-tokens")
      .optionally()
      .reply(...problem(401, "unauthenticated", "Sign in to continue."));
    await out.navigate("accessTokens");
    await out.expectState((state) => {
      expect(state.router.current?.name).toBe("signIn");
      expect(state.router.current?.query).toEqual({
        returnTo: "/access-tokens",
      });
    });
  });

  it("shows the server's sentence when the list can't be loaded, not a code", async () => {
    const app = harness();
    app.http
      .get("/api/access-tokens")
      .reply(
        ...problem(
          500,
          "INTERNAL",
          "The server could not complete the request.",
        ),
      );
    await app.navigate("accessTokens");
    await app.expectState((state) => {
      expect(selectTokensStatus(state)).toBe("failed");
      expect(selectTokensLoadError(state)).toBe(
        "The server could not complete the request.",
      );
    });
  });

  it("refuses a list that carries a secret or a hash, rather than showing it", async () => {
    const app = harness();
    app.http
      .get("/api/access-tokens")
      .reply(200, list({ ...desk, token: SECRET, tokenHash: "ab" }));
    await app.navigate("accessTokens");
    await app.expectState((state) => {
      expect(selectTokensStatus(state)).toBe("failed");
      expect(selectTokenIds(state)).toEqual([]);
      expect(selectTokensLoadError(state)).toBe(
        "Your access tokens could not be loaded.",
      );
    });
  });
});

describe("creating a token", () => {
  it("asks for a name, and sends nothing without one", async () => {
    const app = await onTokens();
    app.dispatch(tokenForm.actions.fieldBlurred("name"));
    await app.expectState((state) => {
      expect(tokenFormTarget.selectors.error("name")(state)).toBe(
        "Name the token, so you can tell it apart later.",
      );
    });
    app.dispatch(tokenForm.actions.submit());
    await app.expectState((state) => {
      expect(tokenFormTarget.selectors.isSubmitting(state)).toBe(false);
      expect(selectRevealedToken(state)).toBeNull();
    });
  });

  it("sends the chosen scopes and lifetime with a fresh key, shows the secret once, and lists the token without it", async () => {
    const app = await onTokens();
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post("/api/access-tokens")
      .matchHeader("x-csrf-token", "csrf-1")
      .reply(
        record(seen, async () => [
          201,
          { ...desk, token: SECRET, hint: "QQQQ" },
        ]),
      );
    app.http.get("/api/access-tokens").reply(200, list(desk));

    fill(app, { name: "  Desk  ", access: "write", days: "90" });
    app.dispatch(tokenForm.actions.submit());
    await app.expectState((state) => {
      expect(selectRevealedToken(state)?.token).toBe(SECRET);
      expect(selectTokenIds(state)).toEqual([desk.id]);
    });

    expect(seen).toHaveLength(1);
    expect(seen[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(seen[0]?.body).toEqual({
      name: "Desk",
      scopes: ["notes:read", "notes:write"],
      expiresInDays: 90,
    });
    // The form is spent, and the secret is in one place only: not in the list, not in the API cache.
    expect(tokenFormTarget.selectors.value("name")(app.getState())).toBe("");
    expect(JSON.stringify(app.getState().api)).not.toContain(SECRET);
    expect(JSON.stringify(selectTokenIds(app.getState()))).not.toContain(
      SECRET,
    );
  });

  it("asks for read access alone by default", async () => {
    const app = await onTokens();
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post("/api/access-tokens")
      .reply(
        record(seen, async () => [
          201,
          { ...laptop, token: SECRET, hint: "QQQQ" },
        ]),
      );
    app.http.get("/api/access-tokens").reply(200, list(laptop));
    fill(app, { name: "Laptop" });
    app.dispatch(tokenForm.actions.submit());
    await app.expectState((state) => {
      expect(selectRevealedToken(state)).not.toBeNull();
    });
    await app.settle();
    expect(seen[0]?.body).toEqual({
      name: "Laptop",
      scopes: ["notes:read"],
      expiresInDays: 30,
    });
  });

  it("forgets the secret when it is dismissed, when the person leaves the page and when they sign out", async () => {
    const created = { ...desk, token: SECRET };
    for (const forget of [
      (app: Awaited<ReturnType<typeof onTokens>>) =>
        app.dispatch(revealDismissed()),
      (app: Awaited<ReturnType<typeof onTokens>>) => {
        app.http.get("/api/notebooks").optionally().reply(200, { items: [] });
        app.http
          .get("/api/notes")
          .optionally()
          .reply(200, { items: [], nextCursor: null });
        return app.dispatch(router.navigate("notes"));
      },
    ]) {
      const app = await onTokens();
      app.http.post("/api/access-tokens").reply(201, created);
      app.http.get("/api/access-tokens").reply(200, list(desk));
      fill(app, { name: "Desk" });
      app.dispatch(tokenForm.actions.submit());
      await app.expectState((state) => {
        expect(selectRevealedToken(state)).not.toBeNull();
      });
      await forget(app);
      await app.expectState((state) => {
        expect(selectRevealedToken(state)).toBeNull();
      });
    }

    const app = await onTokens();
    app.http.post("/api/access-tokens").reply(201, created);
    app.http.get("/api/access-tokens").reply(200, list(desk));
    fill(app, { name: "Desk" });
    app.dispatch(tokenForm.actions.submit());
    await app.expectState((state) => {
      expect(selectRevealedToken(state)).not.toBeNull();
    });
    app.http.delete("/api/session").reply(204);
    await app.dispatch(signOut());
    expect(selectRevealedToken(app.getState())).toBeNull();
    expect(JSON.stringify(app.getState())).not.toContain(SECRET);
  });

  it("says so when the server refuses, and keeps what was typed", async () => {
    const app = await onTokens();
    app.http
      .post("/api/access-tokens")
      .reply(
        ...problem(
          409,
          "too_many_tokens",
          "You already hold the most tokens allowed. Revoke one first.",
        ),
      );
    app.http.get("/api/access-tokens").reply(200, list());
    fill(app, { name: "Desk" });
    app.dispatch(tokenForm.actions.submit());
    await app.expectState((state) => {
      expect(tokenFormTarget.selectors.submitError(state)).toBe(
        "You already hold the most tokens allowed. Revoke one first.",
      );
      expect(tokenFormTarget.selectors.value("name")(state)).toBe("Desk");
      expect(selectRevealedToken(state)).toBeNull();
    });
    await app.settle();
  });

  it("doesn't offer a retry when the answer is lost: the secret couldn't be shown again", async () => {
    const app = await onTokens();
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post("/api/access-tokens")
      .reply(record(seen, () => Promise.reject(new Error("socket hang up"))));
    app.http.get("/api/access-tokens").reply(200, list(desk));
    fill(app, { name: "Desk" });
    app.dispatch(tokenForm.actions.submit());
    await app.expectState((state) => {
      expect(tokenFormTarget.selectors.submitError(state)).toMatch(
        /couldn't confirm that the token was created.*revoke it and create another/,
      );
    });

    // Another press is a new intent with a new key.
    app.http
      .post("/api/access-tokens")
      .reply(record(seen, async () => [201, { ...desk, token: SECRET }]));
    app.http.get("/api/access-tokens").reply(200, list(desk));
    app.dispatch(tokenForm.actions.submit());
    await app.expectState((state) => {
      expect(selectRevealedToken(state)).not.toBeNull();
    });
    await app.settle();
    expect(seen).toHaveLength(2);
    expect(seen[1]?.key).not.toBe(seen[0]?.key);
  });
});

describe("revoking a token", () => {
  it("revokes one token with a CSRF token and a key, and drops it from the list", async () => {
    const app = await onTokens(laptop, desk);
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post(`/api/access-tokens/${desk.id}/revoke`)
      .matchHeader("x-csrf-token", "csrf-1")
      .reply(
        record(seen, async () => [
          200,
          { id: desk.id, revokedAt: "2026-12-02T10:00:00.000Z" },
        ]),
      );
    app.http.get("/api/access-tokens").reply(200, list(laptop));

    await app.dispatch(revokeToken(desk.id));
    await app.settle();

    expect(seen[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
    expect(selectTokenIds(app.getState())).toEqual([laptop.id]);
    expect(selectIsRevoking(app.getState(), desk.id)).toBe(false);
    expect(selectRevokeError(app.getState())).toBeNull();
  });

  it("replays the same key after a lost answer, and says what happened", async () => {
    const app = await onTokens(desk);
    const seen: Array<{ key: string; body: unknown }> = [];
    app.http
      .post(`/api/access-tokens/${desk.id}/revoke`)
      .reply(record(seen, () => Promise.reject(new Error("socket hang up"))));
    app.http.get("/api/access-tokens").reply(200, list(desk));
    await app.dispatch(revokeToken(desk.id));
    await app.settle();
    expect(selectRevokeError(app.getState())).toBe(
      "We couldn't confirm that it was revoked. Revoke it again to make sure.",
    );

    app.http
      .post(`/api/access-tokens/${desk.id}/revoke`)
      .reply(
        record(seen, async () => [
          200,
          { id: desk.id, revokedAt: "2026-12-02T10:00:00.000Z" },
        ]),
      );
    app.http.get("/api/access-tokens").reply(200, list());
    await app.dispatch(revokeToken(desk.id));
    await app.settle();

    expect(seen[1]?.key).toBe(seen[0]?.key);
    expect(selectTokenIds(app.getState())).toEqual([]);
    expect(selectRevokeError(app.getState())).toBeNull();
  });

  it("shows the server's sentence when a token can't be revoked", async () => {
    const app = await onTokens(desk);
    app.http
      .post(`/api/access-tokens/${desk.id}/revoke`)
      .reply(...problem(404, "not_found", "That token doesn't exist."));
    app.http.get("/api/access-tokens").reply(200, list());
    await app.dispatch(revokeToken(desk.id));
    await app.settle();
    expect(selectRevokeError(app.getState())).toBe("That token doesn't exist.");
  });
});
