import { problemSchema } from "@keel-starter/contracts/problem";
import { SESSION_COOKIE, session } from "@keel-starter/contracts/session";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "./app.ts";
import type { Bindings } from "./env.ts";
import { requireSession } from "./modules/session/public.ts";
import { TestBrowser } from "./testing/browser.ts";
import { createTestDatabase, type TestDatabase } from "./testing/database.ts";

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.dispose());

/**
 * The app with one extra route behind `requireSession`, the way a feature's
 * routes are: it answers who the session says is calling, nothing from the
 * request. The route is here only so the checks have something unsafe to hit.
 */
function appWithProtectedRoute(): ReturnType<typeof createApp> {
  const app = createApp();
  app.post("/api/protected", requireSession({ csrf: true }), (c) =>
    c.json({ userId: c.get("actor").userId }),
  );
  return app;
}

const browser = (origin?: string, env: Bindings = database.env) =>
  new TestBrowser(appWithProtectedRoute(), env, origin);
let counter = 0;
const email = (name: string) => `${name}-${++counter}@example.test`;

async function signedIn(name: string, origin?: string) {
  const person = browser(origin);
  const reply = await person.signUp(name, email(name.toLowerCase()));
  expect(reply.status).toBe(201);
  return person;
}

describe("sessions", () => {
  it("sign-up starts a real session with an HttpOnly cookie and a public body", async () => {
    const ada = browser();
    const reply = await ada.signUp("Ada", email("ada"), "a long password");
    expect(reply.status).toBe(201);
    const parsed = session.parse(reply.body);
    expect(parsed.user.name).toBe("Ada");
    // Nothing secret travels in the body.
    expect(JSON.stringify(reply.body)).not.toMatch(/password|"token"|"email"/i);
    expect(Object.keys(reply.body as object).sort()).toEqual([
      "csrfToken",
      "user",
    ]);

    const cookie = reply.setCookies.find((value) =>
      value.startsWith(`${SESSION_COOKIE}=`),
    );
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    // Plain HTTP on localhost, so no Secure attribute.
    expect(cookie).not.toMatch(/Secure/i);
  });

  it("marks the cookie Secure away from localhost", async () => {
    const remote = browser("https://app.example.com");
    const reply = await remote.signUp("Remote", email("remote"));
    expect(reply.status).toBe(201);
    expect(reply.setCookies.join("\n")).toMatch(/Secure/i);
  });

  it("returns the same public session, with a stable CSRF token, until sign-out", async () => {
    const ada = await signedIn("Ada");
    const first = await ada.get("/api/session");
    const second = await ada.get("/api/session");
    expect(first.status).toBe(200);
    expect(first.body).toEqual(second.body);
    expect((first.body as { csrfToken: string }).csrfToken).toBe(ada.csrfToken);
  });

  it("signs the same person in again with a new session and CSRF token", async () => {
    const address = email("two-devices");
    const laptop = browser();
    await laptop.signUp("Two", address);
    const phone = browser();
    const reply = await phone.signIn(address);
    expect(reply.status).toBe(200);
    expect(session.parse(reply.body).user.name).toBe("Two");
    expect(phone.csrfToken).not.toBe(laptop.csrfToken);
    // One device's CSRF token is not valid for the other's session.
    const wrong = await phone.post("/api/protected", {
      csrf: laptop.csrfToken,
    });
    expect(wrong.status).toBe(403);
    expect(wrong.code).toBe("csrf_invalid");
  });

  it("answers no session with a 401 problem, and bad credentials with another", async () => {
    const anonymous = browser();
    const none = await anonymous.get("/api/session");
    expect(none.status).toBe(401);
    expect(none.headers.get("content-type")).toBe("application/problem+json");
    expect(none.code).toBe("unauthenticated");
    expect(problemSchema.parse(none.body).requestId).toBe(
      none.headers.get("x-request-id"),
    );

    const address = email("grace");
    await browser().signUp("Grace", address);
    const bad = await anonymous.signIn(address, "wrong password");
    expect(bad.status).toBe(401);
    expect(bad.code).toBe("invalid_credentials");
    expect(bad.setCookies).toEqual([]);
    const unknown = await anonymous.signIn(email("nobody"));
    expect(unknown.code).toBe("invalid_credentials");
  });

  it("refuses a second account for the same email", async () => {
    const address = email("dup");
    await browser().signUp("First", address);
    const again = await browser().signUp("Second", address);
    expect(again.status).toBe(409);
    expect(again.code).toBe("email_taken");
  });

  it("rejects a weak password as a 400 problem that does not echo it", async () => {
    const reply = await browser().post("/api/session/sign-up", {
      json: { name: "X", email: email("weak"), password: "short" },
    });
    expect(reply.status).toBe(400);
    expect(reply.code).toBe("invalid_request");
    expect(JSON.stringify(reply.body)).not.toContain('short"');
  });

  it("ends the session on sign-out, which needs the CSRF token", async () => {
    const ada = await signedIn("Ada");
    const noToken = await ada.send("DELETE", "/api/session", { csrf: null });
    expect(noToken.status).toBe(403);
    expect(noToken.code).toBe("csrf_invalid");
    expect((await ada.get("/api/session")).status).toBe(200);

    const out = await ada.send("DELETE", "/api/session");
    expect(out.status).toBe(204);
    expect((await ada.get("/api/session")).status).toBe(401);
  });
});

describe("unsafe request checks", () => {
  it("lets a signed-in person through and tells the route who they are from the session", async () => {
    const ada = await signedIn("Ada");
    const reply = await ada.post("/api/protected");
    expect(reply.status).toBe(200);
    const me = await ada.get("/api/session");
    expect((reply.body as { userId: string }).userId).toBe(
      (me.body as { user: { id: string } }).user.id,
    );
  });

  it("refuses an unsafe request from another origin or with none", async () => {
    const ada = await signedIn("Ada");
    for (const origin of ["https://evil.example", null]) {
      const reply = await ada.post("/api/protected", { origin });
      expect(reply.status).toBe(403);
      expect(reply.code).toBe("forbidden");
    }
  });

  it("refuses sign-in from a foreign origin, but not one with no Origin", async () => {
    const address = email("origin");
    await browser().signUp("O", address);
    const foreign = await browser().post("/api/session", {
      json: { email: address, password: "correct horse" },
      origin: "https://evil.example",
    });
    expect(foreign.status).toBe(403);
    const bare = await browser().post("/api/session", {
      json: { email: address, password: "correct horse" },
      origin: null,
    });
    expect(bare.status).toBe(200);
  });

  it("accepts an origin listed in TRUSTED_ORIGINS", async () => {
    const env: Bindings = {
      ...database.env,
      TRUSTED_ORIGINS: "http://localhost:5173",
    };
    const vite = browser("http://localhost:8787", env);
    await vite.signUp("Vite", email("vite"));
    const reply = await vite.post("/api/protected", {
      origin: "http://localhost:5173",
    });
    expect(reply.status).toBe(200);
  });

  it("requires a session before it looks at anything else", async () => {
    const reply = await browser().post("/api/protected", { csrf: "x" });
    expect(reply.status).toBe(401);
    expect(reply.code).toBe("unauthenticated");
  });
});
