import {
  DEVICE_CLIENT_ID,
  deviceAuthorisation,
  deviceToken,
} from "@keel-notes/contracts/device";
import { session } from "@keel-notes/contracts/session";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "../../app.ts";
import { type Send, TestBrowser } from "../../testing/browser.ts";
import {
  createTestDatabase,
  type TestDatabase,
} from "../../testing/database.ts";

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.dispose());

const browser = () => new TestBrowser(createApp(), database.env);
let counter = 0;
async function signedIn(name: string) {
  const person = browser();
  const reply = await person.signUp(
    name,
    `${name.toLowerCase()}-${++counter}@example.test`,
  );
  expect(reply.status).toBe(201);
  return person;
}

/** A command line: no cookie, no Origin and no CSRF token. */
const program: Send = { origin: null, csrf: null };

async function requestCode() {
  const reply = await browser().post("/api/session/device/code", {
    ...program,
    json: { clientId: DEVICE_CLIENT_ID },
  });
  expect(reply.status).toBe(200);
  return deviceAuthorisation.parse(reply.body);
}

const poll = (deviceCode: string, clientId = DEVICE_CLIENT_ID) =>
  browser().post("/api/session/device/token", {
    ...program,
    json: { clientId, deviceCode },
  });

const decide = (
  person: TestBrowser,
  step: "check" | "approve" | "deny",
  userCode: string,
) => person.post(`/api/session/device/${step}`, { json: { userCode } });

/** Signs a command line in as `person` and returns its token. */
async function approvedToken(person: TestBrowser) {
  const codes = await requestCode();
  expect((await decide(person, "approve", codes.userCode)).status).toBe(204);
  const reply = await poll(codes.deviceCode);
  expect(reply.status).toBe(200);
  return deviceToken.parse(reply.body).token;
}

const bearer = (token: string): Send => ({
  ...program,
  headers: { authorization: `Bearer ${token}` },
});

describe("asking for a code", () => {
  it("needs no session or Origin, and points at the app's own /device page", async () => {
    const codes = await requestCode();
    expect(codes.verificationUri).toBe("http://localhost:8787/device");
    expect(codes.verificationUriComplete).toBe(
      `http://localhost:8787/device?user_code=${codes.userCode}`,
    );
    expect(codes.interval).toBe(5);
    expect(codes.expiresIn).toBeGreaterThan(0);
  });

  it("refuses a program it doesn't know", async () => {
    const reply = await browser().post("/api/session/device/code", {
      ...program,
      json: { clientId: "someone-else" },
    });
    expect(reply.status).toBe(400);
    expect(reply.code).toBe("invalid_client");
  });

  it("refuses a request from another site", async () => {
    const reply = await browser().post("/api/session/device/code", {
      origin: "https://elsewhere.example",
      json: { clientId: DEVICE_CLIENT_ID },
    });
    expect(reply.status).toBe(403);
  });

  it("can't bind a code to an account in advance", async () => {
    const reply = await browser().post("/api/session/device/code", {
      ...program,
      json: { clientId: DEVICE_CLIENT_ID, user_id: "someone" },
    });
    expect(reply.status).toBe(400);
    expect(reply.code).toBe("invalid_request");
  });
});

describe("polling", () => {
  it("waits for a person, and says so when asked too often", async () => {
    const codes = await requestCode();
    const first = await poll(codes.deviceCode);
    expect([first.status, first.code]).toEqual([400, "authorization_pending"]);
    const second = await poll(codes.deviceCode);
    expect([second.status, second.code]).toEqual([400, "slow_down"]);
  });

  it("gives the token once", async () => {
    const ada = await signedIn("Ada");
    const codes = await requestCode();
    await decide(ada, "approve", codes.userCode);
    expect((await poll(codes.deviceCode)).status).toBe(200);
    const again = await poll(codes.deviceCode);
    expect([again.status, again.code]).toEqual([400, "invalid_grant"]);
  });

  it("refuses a code nobody issued", async () => {
    const reply = await poll("not-a-device-code");
    expect([reply.status, reply.code]).toEqual([400, "invalid_grant"]);
  });
});

describe("a person's decision", () => {
  it("shows which program is asking, then approves it, however the code is typed", async () => {
    const ada = await signedIn("Ada");
    const codes = await requestCode();
    const typed = `${codes.userCode.slice(0, 4)}-${codes.userCode.slice(4)}`;
    const checked = await decide(ada, "check", typed.toLowerCase());
    expect(checked.status).toBe(200);
    expect(checked.body).toMatchObject({ clientId: DEVICE_CLIENT_ID });
    expect((await decide(ada, "approve", codes.userCode)).status).toBe(204);
    // A repeat after a lost reply answers the same; the opposite is refused.
    expect((await decide(ada, "approve", codes.userCode)).status).toBe(204);
    const deny = await decide(ada, "deny", codes.userCode);
    expect([deny.status, deny.code]).toEqual([409, "code_already_used"]);
  });

  it("tells the program when it is denied", async () => {
    const ada = await signedIn("Ada");
    const codes = await requestCode();
    expect((await decide(ada, "deny", codes.userCode)).status).toBe(204);
    expect((await decide(ada, "deny", codes.userCode)).status).toBe(204);
    const approve = await decide(ada, "approve", codes.userCode);
    expect(approve.code).toBe("code_already_used");
    const reply = await poll(codes.deviceCode);
    expect([reply.status, reply.code]).toEqual([400, "access_denied"]);
  });

  it("belongs to whoever looked the code up first", async () => {
    const ada = await signedIn("Ada");
    const eve = await signedIn("Eve");
    const codes = await requestCode();
    await decide(ada, "check", codes.userCode);
    for (const step of ["check", "approve", "deny"] as const) {
      const reply = await decide(eve, step, codes.userCode);
      expect([step, reply.status, reply.code]).toEqual([
        step,
        404,
        "not_found",
      ]);
    }
    expect((await poll(codes.deviceCode)).code).toBe("authorization_pending");
  });

  it("needs a session and its CSRF token", async () => {
    const codes = await requestCode();
    const stranger = await decide(browser(), "approve", codes.userCode);
    expect(stranger.status).toBe(401);
    const ada = await signedIn("Ada");
    const forged = await ada.post("/api/session/device/approve", {
      csrf: null,
      json: { userCode: codes.userCode },
    });
    expect([forged.status, forged.code]).toEqual([403, "csrf_invalid"]);
  });

  it("is refused once the code has expired", async () => {
    const ada = await signedIn("Ada");
    const codes = await requestCode();
    await database.env.DB.prepare(
      "UPDATE device_code SET expires_at = 0 WHERE user_code = ?",
    )
      .bind(codes.userCode)
      .run();
    const reply = await decide(ada, "approve", codes.userCode);
    expect([reply.status, reply.code]).toEqual([400, "expired_token"]);
    expect((await poll(codes.deviceCode)).code).toBe("expired_token");
  });
});

describe("the token it hands out", () => {
  it("is a session of the person's: it reads, and writes with the same proofs as a browser", async () => {
    const ada = await signedIn("Ada");
    const token = await approvedToken(ada);
    const who = await browser().get("/api/session", bearer(token));
    expect(who.status).toBe(200);
    const { user, csrfToken } = session.parse(who.body);
    expect(user.name).toBe("Ada");

    const write = (send: Send) =>
      browser().post("/api/notes", {
        ...bearer(token),
        key: crypto.randomUUID(),
        json: { title: "From a terminal", body: "" },
        ...send,
      });
    expect((await write({ csrf: csrfToken })).status).toBe(403);
    expect(
      (await write({ origin: "http://localhost:8787", csrf: null })).status,
    ).toBe(403);
    const written = await write({
      origin: "http://localhost:8787",
      csrf: csrfToken,
    });
    expect(written.status).toBe(201);
    const listed = await ada.get("/api/notes");
    expect(JSON.stringify(listed.body)).toContain("From a terminal");
  });

  it("stops working when the command line signs out, and leaves the browser signed in", async () => {
    const ada = await signedIn("Ada");
    const token = await approvedToken(ada);
    const who = session.parse(
      (await browser().get("/api/session", bearer(token))).body,
    );
    const out = await browser().send("DELETE", "/api/session", {
      ...bearer(token),
      origin: "http://localhost:8787",
      csrf: who.csrfToken,
    });
    expect(out.status).toBe(204);
    const after = await browser().get("/api/session", bearer(token));
    expect(after.status).toBe(401);
    expect((await ada.get("/api/session")).status).toBe(200);
  });

  it("means nothing when it is made up", async () => {
    const reply = await browser().get("/api/session", bearer("made-up"));
    expect(reply.status).toBe(401);
  });
});
