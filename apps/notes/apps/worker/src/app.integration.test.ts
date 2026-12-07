import { problemSchema } from "@keel-notes/contracts/problem";
import { session } from "@keel-notes/contracts/session";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "./app.ts";
import type { Bindings } from "./env.ts";
import { TestBrowser } from "./testing/browser.ts";
import { createTestDatabase, type TestDatabase } from "./testing/database.ts";

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.dispose());

const browser = (origin?: string) =>
  new TestBrowser(createApp(), database.env, origin);
const key = () => crypto.randomUUID();
let counter = 0;
const email = (name: string) => `${name}-${++counter}@example.test`;

async function signedIn(name: string, origin?: string) {
  const person = browser(origin);
  const reply = await person.signUp(name, email(name.toLowerCase()));
  expect(reply.status).toBe(201);
  return person;
}

async function createNote(
  person: TestBrowser,
  title = "Apples",
  body = "Pick some.",
  idempotencyKey = key(),
) {
  const reply = await person.post("/api/notes", {
    json: { title, body },
    key: idempotencyKey,
  });
  expect(reply.status).toBe(201);
  return reply.body as {
    commandId: string;
    eventId: string;
    revision: number;
    noteId: string;
  };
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
      value.startsWith("keel_notes_session="),
    );
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    // Plain HTTP on localhost, so no Secure attribute.
    expect(cookie).not.toMatch(/Secure/i);
  });

  it("marks the cookie Secure away from localhost", async () => {
    const remote = browser("https://notes.example.com");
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

  it("gives each sign-in its own session and CSRF token", async () => {
    const address = email("two-devices");
    const laptop = browser();
    await laptop.signUp("Two", address);
    const phone = browser();
    const reply = await phone.signIn(address);
    expect(reply.status).toBe(200);
    expect(phone.csrfToken).not.toBe(laptop.csrfToken);
    // One device's CSRF token is not valid for the other's session.
    const wrong = await phone.post("/api/notes", {
      json: { title: "x", body: "" },
      key: key(),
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

  it("rejects a weak password and a malformed body as 400 problems", async () => {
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
  it("refuses an unsafe request from another origin or with none", async () => {
    const ada = await signedIn("Ada");
    for (const origin of ["https://evil.example", null]) {
      const reply = await ada.post("/api/notes", {
        json: { title: "x", body: "" },
        key: key(),
        origin,
      });
      expect(reply.status).toBe(403);
      expect(reply.code).toBe("forbidden");
    }
    const list = await ada.get("/api/notes");
    expect((list.body as { items: unknown[] }).items).toEqual([]);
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
    const app = createApp();
    const env: Bindings = { ...database.env };
    env.TRUSTED_ORIGINS = "http://localhost:5173";
    const vite = new TestBrowser(app, env, "http://localhost:8787");
    await vite.signUp("Vite", email("vite"));
    const reply = await vite.post("/api/notes", {
      json: { title: "From Vite", body: "" },
      key: key(),
      origin: "http://localhost:5173",
    });
    expect(reply.status).toBe(201);
  });

  it("requires a session before it looks at the body", async () => {
    const reply = await browser().post("/api/notes", {
      json: { nonsense: true },
      key: "not-a-uuid",
      csrf: "x",
    });
    expect(reply.status).toBe(401);
    expect(reply.code).toBe("unauthenticated");
  });

  it("answers a bad idempotency key, a bad body and a bad path as 400 problems", async () => {
    const ada = await signedIn("Ada");
    const noKey = await ada.post("/api/notes", {
      json: { title: "x", body: "" },
    });
    expect(noKey.status).toBe(400);
    expect(noKey.code).toBe("invalid_request");
    expect(problemSchema.parse(noKey.body).detail).toContain("idempotency-key");

    const emptyTitle = await ada.post("/api/notes", {
      json: { title: "   ", body: "" },
      key: key(),
    });
    expect(emptyTitle.status).toBe(400);
    const longBody = await ada.post("/api/notes", {
      json: { title: "x", body: "b".repeat(20_001) },
      key: key(),
    });
    expect(longBody.status).toBe(400);
    const extra = await ada.post("/api/notes", {
      json: { title: "x", body: "", ownerId: "someone" },
      key: key(),
    });
    expect(extra.status).toBe(400);
    const badPath = await ada.get("/api/notes/not%20an%20id");
    expect(badPath.status).toBe(400);
    const badJson = await ada.post("/api/notes", {
      headers: { "content-type": "application/json" },
      key: key(),
    });
    expect(badJson.status).toBe(400);
  });
});

describe("a private note, end to end over HTTP", () => {
  it("creates, reads, replays after a lost response, and hides the note from others", async () => {
    const ada = await signedIn("Ada");
    const bob = await signedIn("Bob");

    const idempotencyKey = key();
    const first = await createNote(ada, "Apples", "Pick some.", idempotencyKey);
    expect(first).toMatchObject({ commandId: idempotencyKey, revision: 1 });

    // The response was lost; the same intent is sent again.
    const replay = await createNote(
      ada,
      "Apples",
      "Pick some.",
      idempotencyKey,
    );
    expect(replay).toEqual(first);

    const read = await ada.get(`/api/notes/${first.noteId}`);
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({
      note: {
        id: first.noteId,
        title: "Apples",
        body: "Pick some.",
        archived: false,
      },
      revision: 1,
    });

    const list = await ada.get("/api/notes");
    expect((list.body as { items: { id: string }[] }).items).toHaveLength(1);

    // Bob is signed in and still sees nothing, the same way as for a missing id.
    const theirs = await bob.get(`/api/notes/${first.noteId}`);
    const missing = await bob.get("/api/notes/does-not-exist");
    expect(theirs.status).toBe(404);
    expect(theirs.code).toBe("not_found");
    expect({ ...(theirs.body as object), requestId: "", detail: "" }).toEqual({
      ...(missing.body as object),
      requestId: "",
      detail: "",
    });
    const bobList = await bob.get("/api/notes");
    expect((bobList.body as { items: unknown[] }).items).toEqual([]);
    const hijack = await bob.post(`/api/notes/${first.noteId}/rename`, {
      json: { expectedRevision: 1, title: "Mine now" },
      key: key(),
    });
    expect(hijack.status).toBe(404);
    // Bob replaying Ada's key does not reach Ada's receipt either.
    const replayAsBob = await bob.post(`/api/notes/${first.noteId}/rename`, {
      json: { expectedRevision: 1, title: "Apples" },
      key: idempotencyKey,
    });
    expect(replayAsBob.status).toBe(404);
  });

  it("maps rename and archive outcomes to their statuses", async () => {
    const ada = await signedIn("Ada");
    const { noteId } = await createNote(ada);
    const rename = (expectedRevision: number, title: string, k = key()) =>
      ada.post(`/api/notes/${noteId}/rename`, {
        json: { expectedRevision, title },
        key: k,
      });

    const ok = await rename(1, "Pears");
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ revision: 2 });

    const stale = await rename(1, "Plums");
    expect(stale.status).toBe(409);
    expect(stale.code).toBe("revision_conflict");

    const sameKey = key();
    expect((await rename(2, "Figs", sameKey)).status).toBe(200);
    const reused = await rename(3, "Dates", sameKey);
    expect(reused.status).toBe(409);
    expect(reused.code).toBe("command_id_reused");

    const archive = await ada.post(`/api/notes/${noteId}/archive`, {
      json: { expectedRevision: 3 },
      key: key(),
    });
    expect(archive.status).toBe(200);
    const archived = await rename(4, "Too late");
    expect(archived.status).toBe(409);
    expect(archived.code).toBe("note_archived");

    const list = await ada.get("/api/notes");
    expect((list.body as { items: unknown[] }).items).toEqual([]);
    const read = await ada.get(`/api/notes/${noteId}`);
    expect(read.body).toMatchObject({ note: { archived: true }, revision: 4 });
  });

  it("pages with an opaque cursor and refuses a made-up one", async () => {
    const ada = await signedIn("Ada");
    for (const title of ["One", "Two", "Three"]) {
      await createNote(ada, title);
    }
    const first = await ada.get("/api/notes?limit=2");
    const page1 = first.body as {
      items: { title: string }[];
      nextCursor: string;
    };
    expect(page1.items).toHaveLength(2);
    expect(typeof page1.nextCursor).toBe("string");
    const second = await ada.get(
      `/api/notes?limit=2&cursor=${encodeURIComponent(page1.nextCursor)}`,
    );
    const page2 = second.body as {
      items: { title: string }[];
      nextCursor: null;
    };
    expect(page2.items).toHaveLength(1);
    expect(page2.nextCursor).toBeNull();
    expect(
      [...page1.items, ...page2.items].map((item) => item.title).sort(),
    ).toEqual(["One", "Three", "Two"]);

    const forged = await ada.get("/api/notes?cursor=junk");
    expect(forged.status).toBe(400);
    expect(forged.code).toBe("invalid_cursor");
    expect((await ada.get("/api/notes?limit=500")).status).toBe(400);
    expect((await ada.get("/api/notes?limit=0")).status).toBe(400);
  });
});

describe("failures", () => {
  it("answers an unknown API route with a 404 problem and a request id", async () => {
    const reply = await browser().get("/api/nope");
    expect(reply.status).toBe(404);
    expect(reply.code).toBe("route_not_found");
    expect(problemSchema.parse(reply.body).requestId).toBe(
      reply.headers.get("x-request-id"),
    );
  });
});

describe("the OpenAPI document", () => {
  interface Operation {
    operationId: string;
    security?: Record<string, string[]>[];
    parameters?: { name: string; in: string; required?: boolean }[];
    responses: Record<string, { content?: Record<string, unknown> }>;
  }
  interface Document {
    openapi: string;
    paths: Record<string, Record<string, Operation>>;
    components: { securitySchemes: Record<string, Record<string, string>> };
  }
  const load = async () => {
    const reply = await browser().get("/api/openapi.json");
    expect(reply.status).toBe(200);
    return reply.body as Document;
  };

  it("is generated from the registered routes at OpenAPI 3.1", async () => {
    const document = await load();
    expect(document.openapi).toBe("3.1.0");
    expect(Object.keys(document.paths).sort()).toEqual([
      "/api/access-tokens",
      "/api/access-tokens/{tokenId}/revoke",
      "/api/attachments/{attachmentId}/content",
      "/api/attachments/{attachmentId}/finalise",
      "/api/notebooks",
      "/api/notebooks/{notebookId}/activity",
      "/api/notebooks/{notebookId}/members",
      "/api/notebooks/{notebookId}/members/{userId}/remove",
      "/api/notebooks/{notebookId}/notes",
      "/api/notes",
      "/api/notes/{noteId}",
      "/api/notes/{noteId}/archive",
      "/api/notes/{noteId}/attachments",
      "/api/notes/{noteId}/rename",
      "/api/session",
      "/api/session/device/approve",
      "/api/session/device/check",
      "/api/session/device/code",
      "/api/session/device/deny",
      "/api/session/device/token",
      "/api/session/sign-up",
    ]);
  });

  it("names the real cookie and the CSRF header as security schemes", async () => {
    const { securitySchemes } = (await load()).components;
    expect(securitySchemes.session).toMatchObject({
      type: "apiKey",
      in: "cookie",
      name: "keel_notes_session",
    });
    expect(securitySchemes.csrf).toMatchObject({
      type: "apiKey",
      in: "header",
      name: "x-csrf-token",
    });
  });

  it("requires the cookie, the CSRF header and the idempotency key on every note mutation", async () => {
    const { paths } = await load();
    for (const [path, method] of [
      ["/api/notes", "post"],
      ["/api/notes/{noteId}/rename", "post"],
      ["/api/notes/{noteId}/archive", "post"],
      ["/api/notebooks/{notebookId}/notes", "post"],
      ["/api/notebooks/{notebookId}/members", "post"],
      ["/api/notebooks/{notebookId}/members/{userId}/remove", "post"],
      ["/api/access-tokens", "post"],
      ["/api/access-tokens/{tokenId}/revoke", "post"],
      ["/api/notes/{noteId}/attachments", "post"],
      ["/api/attachments/{attachmentId}/finalise", "post"],
    ] as const) {
      const operation = paths[path]?.[method];
      expect(operation?.security).toEqual([{ session: [], csrf: [] }]);
      const headers = (operation?.parameters ?? [])
        .filter((parameter) => parameter.in === "header" && parameter.required)
        .map((parameter) => parameter.name)
        .sort();
      expect(headers).toEqual(["idempotency-key", "x-csrf-token"]);
    }
    expect(paths["/api/notes/{noteId}"]?.get?.security).toEqual([
      { session: [] },
    ]);
    // Listing tokens takes the cookie alone; the secret is only ever in the create response.
    expect(paths["/api/access-tokens"]?.get?.security).toEqual([
      { session: [] },
    ]);
  });

  it("documents the statuses each route can really return", async () => {
    const { paths } = await load();
    const statuses = (path: string, method: string) =>
      Object.keys(paths[path]?.[method]?.responses ?? {}).sort();
    expect(statuses("/api/notes/{noteId}/rename", "post")).toEqual([
      "200",
      "400",
      "401",
      "403",
      "404",
      "409",
      "500",
    ]);
    expect(statuses("/api/notes/{noteId}", "get")).toEqual([
      "200",
      "400",
      "401",
      "404",
      "500",
    ]);
    expect(statuses("/api/session", "post")).toEqual([
      "200",
      "400",
      "401",
      "403",
      "500",
    ]);
  });

  it("serves every failure as problem+json and every success as json, except the bytes of a download", async () => {
    const { paths } = await load();
    const responses = Object.entries(paths)
      .flatMap(([path, operations]) =>
        Object.entries(operations).map(([method, operation]) => ({
          path,
          method,
          operation,
        })),
      )
      .flatMap(({ path, method, operation }) =>
        Object.entries(operation.responses).map(
          ([status, response]) => ({ path, method, status, response }) as const,
        ),
      )
      .filter(({ status }) => status !== "204");
    expect(responses.length).toBeGreaterThan(20);
    for (const { path, method, status, response } of responses) {
      const bytes =
        method === "get" &&
        path === "/api/attachments/{attachmentId}/content" &&
        status === "200";
      expect(Object.keys(response.content ?? {})).toEqual([
        Number(status) >= 400
          ? "application/problem+json"
          : bytes
            ? "application/octet-stream"
            : "application/json",
      ]);
    }
  });

  it("documents the attachment routes: bytes in, bytes out, and every refusal the Worker can give", async () => {
    const { paths } = await load();
    const statuses = (path: string, method: string) =>
      Object.keys(paths[path]?.[method]?.responses ?? {}).sort();
    const upload = paths["/api/attachments/{attachmentId}/content"]?.put as
      | (Operation & { requestBody?: { content: Record<string, unknown> } })
      | undefined;
    expect(Object.keys(upload?.requestBody?.content ?? {})).toEqual([
      "application/octet-stream",
    ]);
    expect(upload?.security).toEqual([{ session: [], csrf: [] }]);
    expect(statuses("/api/attachments/{attachmentId}/content", "put")).toEqual([
      "200",
      "400",
      "401",
      "403",
      "404",
      "409",
      "422",
      "500",
    ]);
    expect(statuses("/api/notes/{noteId}/attachments", "post")).toEqual([
      "201",
      "400",
      "401",
      "403",
      "404",
      "409",
      "413",
      "500",
    ]);
    expect(
      paths["/api/attachments/{attachmentId}/content"]?.get?.security,
    ).toEqual([{ session: [] }]);
  });

  it("does not contain any secret", async () => {
    const text = JSON.stringify(await load());
    expect(text).not.toContain(database.env.BETTER_AUTH_SECRET);
    expect(text).not.toContain(database.env.CSRF_SECRET);
  });
});
