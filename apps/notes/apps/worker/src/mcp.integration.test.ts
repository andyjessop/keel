import { createdAccessToken } from "@keel-notes/contracts/tokens";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { connectMcp } from "./testing/mcp.ts";
import {
  eventually,
  Person,
  queryD1,
  startTestWorker,
  type TestWorker,
} from "./testing/worker.ts";

/**
 * The MCP endpoint, end to end in workerd: the real Worker, D1 and Durable
 * Object, and the official MCP SDK's own client over Streamable HTTP with a
 * bearer token. Nothing here is mocked; the tests that need a person to be
 * signed in sign up through the real routes and create their tokens the way
 * the settings page does.
 */
let worker: TestWorker;
const open: Client[] = [];

beforeAll(async () => {
  worker = await startTestWorker();
}, 180_000);
afterAll(async () => {
  await Promise.allSettled(open.map((client) => client.close()));
  await worker?.dispose();
});

let counter = 0;
async function person(name: string): Promise<Person> {
  const who = new Person(worker, `${name}${++counter}`);
  await who.signUp();
  return who;
}

interface Tokened {
  who: Person;
  token: string;
  tokenId: string;
}

/** A person with a token. By default it may read and write. */
async function tokened(
  name: string,
  scopes: string[] = ["notes:read", "notes:write"],
): Promise<Tokened> {
  const who = await person(name);
  const made = await who.createToken({ scopes });
  return { who, token: made.token, tokenId: made.id };
}

async function connect(token: string): Promise<Client> {
  const client = await connectMcp(worker, token);
  open.push(client);
  // Listing first lets the client check every result against the schema the server published.
  await client.listTools();
  return client;
}

interface Result {
  isError?: boolean;
  structuredContent?: { result: Record<string, unknown> };
  content: { type: string; text?: string }[];
}
async function call(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<Result> {
  return (await client.callTool({ name, arguments: args })) as Result;
}

/** The operation's outcome inside a result, which a domain result always has. */
function outcome<T = Record<string, unknown>>(reply: Result): T {
  if (reply.structuredContent === undefined) {
    throw new Error("The reply has no structured content.");
  }
  return reply.structuredContent.result as T;
}

interface NoteView {
  note: { title: string };
  revision: number;
}
async function noteOf(who: Person, noteId: string): Promise<NoteView> {
  const reply = await who.send("GET", `/api/notes/${noteId}`);
  expect(reply.status).toBe(200);
  return (await reply.json()) as NoteView;
}

/** The HTTP rename route with an idempotency key of the caller's choosing. */
async function httpRename(
  who: Person,
  noteId: string,
  commandId: string,
  expectedRevision: number,
  title: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const reply = await fetch(
    new URL(`/api/notes/${noteId}/rename`, worker.origin),
    {
      method: "POST",
      headers: {
        origin: worker.origin,
        cookie: who.cookie,
        "x-csrf-token": who.csrf,
        "idempotency-key": commandId,
        "content-type": "application/json",
      },
      body: JSON.stringify({ expectedRevision, title }),
    },
  );
  return {
    status: reply.status,
    body: (await reply.json()) as Record<string, unknown>,
  };
}

const outbox = (noteId: string) =>
  queryD1<{ event_id: string }>(
    worker.stateDir,
    "SELECT event_id FROM event_outbox WHERE subject = ?",
    noteId,
  );

describe("discovery", () => {
  it("initialises, and lists the three tools with their input and output schemas", async () => {
    const { token } = await tokened("Ada");
    const client = await connect(token);

    expect(client.getServerVersion()).toMatchObject({
      name: "keel-notes",
      title: "Keel Notes",
      websiteUrl: expect.stringMatching(/^https?:\/\/[^/]+$/),
      icons: [{ src: expect.stringMatching(/\/icon\.svg$/) }],
    });
    expect(client.getServerCapabilities()).toHaveProperty("tools");
    expect(client.getInstructions()).toContain("notes_get");

    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "notes_get",
      "notes_list",
      "notes_rename",
    ]);
    for (const tool of tools) {
      expect(tool.description?.length).toBeGreaterThan(20);
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.outputSchema?.type).toBe("object");
      // Strict objects: an argument the contract doesn't name is refused, not ignored.
      expect(tool.inputSchema.additionalProperties).toBe(false);
    }
    const rename = tools.find((tool) => tool.name === "notes_rename");
    expect(rename?.inputSchema.required?.slice().sort()).toEqual([
      "commandId",
      "expectedRevision",
      "noteId",
      "title",
    ]);
    expect(rename?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    });
    expect(
      tools.find((tool) => tool.name === "notes_get")?.annotations,
    ).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
      openWorldHint: false,
    });
    // The result is the operation's own outcome, inside one object.
    expect(Object.keys(rename?.outputSchema?.properties ?? {})).toEqual([
      "result",
    ]);
  });
});

describe("reading and renaming with a token", () => {
  it("reads a note, and renames it to a receipt that is the HTTP route's receipt", async () => {
    const { who, token } = await tokened("Olive");
    const seed = await who.makeNote("Before");
    const client = await connect(token);

    const got = await call(client, "notes_get", { noteId: seed.noteId });
    expect(got.isError).toBeFalsy();
    expect(got.structuredContent?.result).toMatchObject({
      ok: true,
      snapshot: {
        note: { id: seed.noteId, title: "Before", archived: false },
        revision: seed.revision,
      },
    });
    expect(got.content[0]?.text).toContain("Before");

    const commandId = crypto.randomUUID();
    const renamed = await call(client, "notes_rename", {
      noteId: seed.noteId,
      commandId,
      expectedRevision: seed.revision,
      title: "After, over MCP",
    });
    expect(renamed.isError).toBeFalsy();
    const receipt = outcome<{
      ok: true;
      receipt: { commandId: string; eventId: string; revision: number };
    }>(renamed).receipt;
    expect(receipt).toEqual({
      commandId,
      eventId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      revision: seed.revision + 1,
    });
    expect(renamed.content[0]?.text).toContain("renamed");

    // The browser's own read sees it, at the revision the receipt names.
    expect(await noteOf(who, seed.noteId)).toMatchObject({
      note: { title: "After, over MCP" },
      revision: receipt.revision,
    });

    // Replaying the same commandId over HTTP, by the same person, returns the
    // very same receipt, and the note moves no further.
    const replay = await httpRename(
      who,
      seed.noteId,
      commandId,
      seed.revision,
      "After, over MCP",
    );
    expect(replay.status).toBe(200);
    expect(replay.body).toEqual(receipt);
    expect((await noteOf(who, seed.noteId)).revision).toBe(receipt.revision);
    expect(
      outbox(seed.noteId).filter((row) => row.event_id === receipt.eventId),
    ).toHaveLength(1);
  });

  it("answers a command that committed over HTTP with the same receipt when it is repeated over MCP", async () => {
    const { who, token } = await tokened("Hal");
    const seed = await who.makeNote("Start");
    const commandId = crypto.randomUUID();
    const first = await httpRename(
      who,
      seed.noteId,
      commandId,
      seed.revision,
      "Via HTTP",
    );
    expect(first.status).toBe(200);

    const client = await connect(token);
    const again = await call(client, "notes_rename", {
      noteId: seed.noteId,
      commandId,
      expectedRevision: seed.revision,
      title: "Via HTTP",
    });
    expect(again.isError).toBeFalsy();
    expect(again.structuredContent?.result).toEqual({
      ok: true,
      receipt: first.body,
    });
    expect((await noteOf(who, seed.noteId)).revision).toBe(seed.revision + 1);
  });

  it("refuses a reused commandId for a different change, and a stale revision, as domain refusals", async () => {
    const { who, token } = await tokened("Sam");
    const seed = await who.makeNote("One");
    const client = await connect(token);
    const commandId = crypto.randomUUID();
    const ok = await call(client, "notes_rename", {
      noteId: seed.noteId,
      commandId,
      expectedRevision: seed.revision,
      title: "Two",
    });
    expect(ok.isError).toBeFalsy();

    const reused = await call(client, "notes_rename", {
      noteId: seed.noteId,
      commandId,
      expectedRevision: seed.revision,
      title: "A different title",
    });
    expect(reused.isError).toBe(true);
    expect(reused.structuredContent?.result).toEqual({
      ok: false,
      refusal: { code: "command_id_reused" },
    });

    const stale = await call(client, "notes_rename", {
      noteId: seed.noteId,
      commandId: crypto.randomUUID(),
      expectedRevision: seed.revision,
      title: "Three",
    });
    expect(stale.isError).toBe(true);
    expect(stale.structuredContent?.result).toEqual({
      ok: false,
      refusal: { code: "revision_conflict" },
    });
    expect(stale.content[0]?.text).toContain("notes_get");
    expect((await noteOf(who, seed.noteId)).note.title).toBe("Two");
  });

  it("lists a notebook's notes in pages, and refuses a bad cursor", async () => {
    const { who, token } = await tokened("Lena");
    await who.makeNote("a");
    await who.makeNote("b");
    await who.makeNote("c");
    const client = await connect(token);

    const first = await call(client, "notes_list", { limit: 2 });
    const page = outcome<{
      ok: true;
      page: { items: { title: string }[]; nextCursor: string | null };
    }>(first).page;
    expect(page.items).toHaveLength(2);
    expect(page.nextCursor).not.toBeNull();
    const second = await call(client, "notes_list", {
      limit: 2,
      cursor: page.nextCursor,
    });
    expect(
      outcome<{
        page: { items: unknown[] };
      }>(second).page.items,
    ).toHaveLength(1);

    // The page size may be left out.
    const defaulted = await call(client, "notes_list", {});
    expect(defaulted.isError).toBeFalsy();

    const bad = await call(client, "notes_list", { cursor: "not-a-cursor" });
    expect(bad.isError).toBe(true);
    expect(bad.structuredContent?.result).toEqual({
      ok: false,
      refusal: { code: "invalid_cursor" },
    });
  });

  it("shows an open page of another member the change, as the HTTP route does", async () => {
    const owner = await tokened("Olga");
    const seed = await owner.who.makeNote("Shared");
    const mel = await person("Mel");
    await owner.who.share(owner.who.notebookId, mel);
    const probe = mel.openLive(owner.who.notebookId);
    await probe.ask();
    await probe.until(() => probe.last !== undefined, "the first snapshot");

    const client = await connect(owner.token);
    const renamed = await call(client, "notes_rename", {
      noteId: seed.noteId,
      commandId: crypto.randomUUID(),
      expectedRevision: seed.revision,
      title: "Renamed by a program",
    });
    expect(renamed.isError).toBeFalsy();
    const eventId = outcome<{ receipt: { eventId: string } }>(renamed).receipt
      .eventId;
    const frame = await eventually("the rename on Mel's socket", () =>
      probe.frames.find((each) => each.eventId === eventId),
    );
    expect(frame.titles).toContain("Renamed by a program");
    probe.close();
  });
});

describe("access", () => {
  it("answers a person outside the notebook exactly as a note that doesn't exist", async () => {
    const owner = await person("Owen");
    const seed = await owner.makeNote("Private");
    const outsider = await tokened("Ivy");
    const client = await connect(outsider.token);

    const read = await call(client, "notes_get", { noteId: seed.noteId });
    const missing = await call(client, "notes_get", { noteId: "no-such-note" });
    expect(read.isError).toBe(true);
    expect(read.structuredContent).toEqual(missing.structuredContent);
    expect(read.structuredContent?.result).toEqual({
      ok: false,
      refusal: { code: "not_found" },
    });
    expect(JSON.stringify(read)).not.toContain("Private");

    const rename = await call(client, "notes_rename", {
      noteId: seed.noteId,
      commandId: crypto.randomUUID(),
      expectedRevision: seed.revision,
      title: "Hijacked",
    });
    expect(rename.isError).toBe(true);
    expect(rename.structuredContent?.result).toEqual({
      ok: false,
      refusal: { code: "not_found" },
    });
    expect((await noteOf(owner, seed.noteId)).note.title).toBe("Private");
  });

  it("stops a member whose membership has been removed, on the next call, even to replay their own command", async () => {
    const owner = await person("Rhea");
    const seed = await owner.makeNote("Shared at first");
    const member = await tokened("Moe");
    await owner.share(owner.notebookId, member.who);
    const client = await connect(member.token);

    const commandId = crypto.randomUUID();
    const before = await call(client, "notes_rename", {
      noteId: seed.noteId,
      commandId,
      expectedRevision: seed.revision,
      title: "Renamed by the member",
    });
    expect(before.isError).toBeFalsy();

    const removal = await owner.remove(owner.notebookId, member.who);
    expect(removal.status).toBe(200);

    for (const result of [
      await call(client, "notes_get", { noteId: seed.noteId }),
      // Their own command, replayed: the stored receipt must not outlive their access.
      await call(client, "notes_rename", {
        noteId: seed.noteId,
        commandId,
        expectedRevision: seed.revision,
        title: "Renamed by the member",
      }),
    ]) {
      expect(result.isError).toBe(true);
      expect(result.structuredContent?.result).toEqual({
        ok: false,
        refusal: { code: "not_found" },
      });
    }
  });

  it("refuses a rename from a read-only token, naming the scope it lacks, and changes nothing", async () => {
    const { who, token } = await tokened("Rae", ["notes:read"]);
    const seed = await who.makeNote("Look, don't touch");
    const client = await connect(token);

    const got = await call(client, "notes_get", { noteId: seed.noteId });
    expect(got.isError).toBeFalsy();

    const denied = await call(client, "notes_rename", {
      noteId: seed.noteId,
      commandId: crypto.randomUUID(),
      expectedRevision: seed.revision,
      title: "Changed",
    });
    expect(denied.isError).toBe(true);
    expect(denied.structuredContent?.result).toEqual({
      ok: false,
      refusal: { code: "insufficient_scope", requiredScope: "notes:write" },
    });
    expect(denied.content[0]?.text).toContain("notes:write");
    expect(await noteOf(who, seed.noteId)).toMatchObject({
      note: { title: "Look, don't touch" },
      revision: seed.revision,
    });
  });

  it("refuses a read from a token that may only write", async () => {
    const { who, token } = await tokened("Wes", ["notes:write"]);
    const seed = await who.makeNote("Write only");
    const client = await connect(token);
    const denied = await call(client, "notes_get", { noteId: seed.noteId });
    expect(denied.isError).toBe(true);
    expect(denied.structuredContent?.result).toEqual({
      ok: false,
      refusal: { code: "insufficient_scope", requiredScope: "notes:read" },
    });
  });

  it("refuses a token the next time it is used once its owner revokes it", async () => {
    const { who, token, tokenId } = await tokened("Una");
    const seed = await who.makeNote("Mine");
    const client = await connect(token);
    expect(
      (await call(client, "notes_get", { noteId: seed.noteId })).isError,
    ).toBeFalsy();

    const revoked = await who.send(
      "POST",
      `/api/access-tokens/${tokenId}/revoke`,
    );
    expect(revoked.status).toBe(200);

    // The client that was already connected is refused on its very next call...
    await expect(
      call(client, "notes_get", { noteId: seed.noteId }),
    ).rejects.toThrow(/401|Unauthori[sz]ed/i);
    // ... and so is a new connection.
    await expect(connectMcp(worker, token)).rejects.toThrow(
      /401|Unauthori[sz]ed/i,
    );
  });
});

describe("a call that is malformed is not a refusal", () => {
  it("answers invalid arguments with a tool error that has no structured result", async () => {
    const { who, token } = await tokened("Max");
    const seed = await who.makeNote("Valid");
    const client = await connect(token);
    const cases: Record<string, unknown>[] = [
      // Not a uuid.
      {
        noteId: seed.noteId,
        commandId: "nope",
        expectedRevision: seed.revision,
        title: "x",
      },
      // Missing the revision.
      { noteId: seed.noteId, commandId: crypto.randomUUID(), title: "x" },
      // An empty title.
      {
        noteId: seed.noteId,
        commandId: crypto.randomUUID(),
        expectedRevision: seed.revision,
        title: "   ",
      },
      // A member the contract doesn't name.
      {
        noteId: seed.noteId,
        commandId: crypto.randomUUID(),
        expectedRevision: seed.revision,
        title: "x",
        archived: true,
      },
    ];
    for (const args of cases) {
      const reply = await call(client, "notes_rename", args);
      expect(reply.isError).toBe(true);
      // No `result`: a domain refusal always carries one, this never does.
      expect(reply.structuredContent).toBeUndefined();
      // The SDK reports it as a tool error whose text carries the JSON-RPC code for invalid params.
      expect(reply.content[0]?.text).toMatch(/-32602.*Input validation error/);
    }
    // Nothing was written.
    expect((await noteOf(who, seed.noteId)).revision).toBe(seed.revision);
  });

  it("answers a tool that doesn't exist the same way", async () => {
    const { token } = await tokened("Nan");
    const client = await connect(token);
    const reply = await call(client, "notes_delete", { noteId: "x" });
    expect(reply.isError).toBe(true);
    expect(reply.structuredContent).toBeUndefined();
  });
});

describe("the endpoint's own checks", () => {
  const post = (headers: Record<string, string>) =>
    fetch(new URL("/api/mcp", worker.origin), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...headers,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "raw", version: "1" },
        },
      }),
    });

  it("answers 401 with a challenge for no token, a malformed one, and an unknown one", async () => {
    for (const authorization of [
      undefined,
      "Bearer not-a-token",
      `Bearer keel_pat_${"A".repeat(43)}`,
      "Basic Zm9vOmJhcg==",
    ]) {
      const reply = await post(authorization ? { authorization } : {});
      expect(reply.status).toBe(401);
      expect(reply.headers.get("www-authenticate")).toMatch(/^Bearer realm=/);
      expect(reply.headers.get("content-type")).toContain(
        "application/problem+json",
      );
      const body = (await reply.json()) as { code: string };
      expect(body.code).toBe("unauthenticated");
    }
  });

  it("ignores a session cookie, so a signed-in browser can't act through it", async () => {
    const who = await person("Cyd");
    const reply = await post({ cookie: who.cookie, origin: worker.origin });
    expect(reply.status).toBe(401);
  });

  it("accepts a token only here: it opens none of the HTTP API", async () => {
    const { token } = await tokened("Dot");
    const headers = { authorization: `Bearer ${token}` };
    for (const [method, path] of [
      ["GET", "/api/notes"],
      ["GET", "/api/session"],
      ["GET", "/api/access-tokens"],
    ] as const) {
      const reply = await fetch(new URL(path, worker.origin), {
        method,
        headers,
      });
      expect(reply.status, `${method} ${path}`).toBe(401);
    }
    // A token can't mint another one: that route takes the session cookie alone.
    const mint = await fetch(new URL("/api/access-tokens", worker.origin), {
      method: "POST",
      headers: {
        ...headers,
        origin: worker.origin,
        "content-type": "application/json",
        "idempotency-key": crypto.randomUUID(),
      },
      body: JSON.stringify({
        name: "x",
        scopes: ["notes:read"],
        expiresInDays: 1,
      }),
    });
    expect(mint.status).toBe(401);
  });

  it("refuses a request that names a foreign Origin, even with a good token", async () => {
    const { token } = await tokened("Eve");
    const reply = await post({
      authorization: `Bearer ${token}`,
      origin: "https://evil.example",
    });
    expect(reply.status).toBe(403);
  });

  it("allows only POST", async () => {
    const { token } = await tokened("Flo");
    for (const method of ["GET", "DELETE", "PUT"]) {
      const reply = await fetch(new URL("/api/mcp", worker.origin), {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(method === "GET" ? {} : { origin: worker.origin }),
        },
      });
      expect(reply.status, method).toBe(405);
      expect(reply.headers.get("allow")).toBe("POST");
    }
  });
});

describe("access tokens over HTTP", () => {
  it("returns the secret once, stores only a hash, and never lists it", async () => {
    const who = await person("Gus");
    const made = await who.createToken({ name: "Desk" });
    expect(createdAccessToken.parse(made).token).toBe(made.token);

    const listed = await who.send("GET", "/api/access-tokens");
    expect(listed.status).toBe(200);
    const text = await listed.text();
    expect(text).not.toContain(made.token);
    const items = (
      JSON.parse(text) as { items: { id: string; hint: string }[] }
    ).items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: made.id,
      name: "Desk",
      hint: made.token.slice(-4),
      scopes: ["notes:read", "notes:write"],
      audience: "/api/mcp",
      status: "active",
    });
    expect(items[0]).not.toHaveProperty("token");
    expect(items[0]).not.toHaveProperty("tokenHash");

    // What is on disk is a SHA-256, not the secret.
    const rows = queryD1<{ token_hash: string; hint: string }>(
      worker.stateDir,
      "SELECT token_hash, hint FROM access_token WHERE id = ?",
      made.id,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]?.token_hash).not.toContain(made.token);
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(made.token),
    );
    expect(rows[0]?.token_hash).toBe(
      Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join(""),
    );
  });

  it("refuses a repeated create, because the secret can't be shown twice, and makes no second token", async () => {
    const who = await person("Hana");
    const commandId = crypto.randomUUID();
    await who.createToken({ commandId });
    await expect(who.createToken({ commandId })).rejects.toThrow("409");
    const listed = await who.send("GET", "/api/access-tokens");
    expect(((await listed.json()) as { items: unknown[] }).items).toHaveLength(
      1,
    );
  });

  it("checks CSRF and Origin on create and revoke, and the shape of the request", async () => {
    const who = await person("Ian");
    const body = JSON.stringify({
      name: "x",
      scopes: ["notes:read"],
      expiresInDays: 7,
    });
    const send = (headers: Record<string, string>, payload = body) =>
      fetch(new URL("/api/access-tokens", worker.origin), {
        method: "POST",
        headers: {
          cookie: who.cookie,
          "content-type": "application/json",
          "idempotency-key": crypto.randomUUID(),
          ...headers,
        },
        body: payload,
      });
    expect((await send({ origin: worker.origin })).status).toBe(403);
    expect(
      (await send({ origin: worker.origin, "x-csrf-token": "wrong" })).status,
    ).toBe(403);
    expect((await send({ "x-csrf-token": who.csrf })).status).toBe(403);
    const good = { origin: worker.origin, "x-csrf-token": who.csrf };
    expect((await send(good)).status).toBe(201);
    for (const bad of [
      { name: "x", scopes: [], expiresInDays: 7 },
      { name: "x", scopes: ["notes:admin"], expiresInDays: 7 },
      { name: "x", scopes: ["notes:read", "notes:read"], expiresInDays: 7 },
      { name: "  ", scopes: ["notes:read"], expiresInDays: 7 },
      { name: "x", scopes: ["notes:read"], expiresInDays: 0 },
      { name: "x", scopes: ["notes:read"], expiresInDays: 4000 },
      { name: "x", scopes: ["notes:read"], expiresInDays: 7, admin: true },
    ]) {
      expect((await send(good, JSON.stringify(bad))).status).toBe(400);
    }
    const signedOut = await fetch(new URL("/api/access-tokens", worker.origin));
    expect(signedOut.status).toBe(401);
  });

  it("lets only the owner revoke a token, and revoking twice gives the same time", async () => {
    const owner = await person("Jo");
    const other = await person("Kit");
    const made = await owner.createToken();

    const stranger = await other.send(
      "POST",
      `/api/access-tokens/${made.id}/revoke`,
    );
    expect(stranger.status).toBe(404);
    const missing = await other.send(
      "POST",
      `/api/access-tokens/${crypto.randomUUID()}/revoke`,
    );
    expect(missing.status).toBe(404);
    // The stranger's attempt changed nothing: the token still works.
    const client = await connect(made.token);
    expect((await call(client, "notes_list", {})).isError).toBeFalsy();

    const first = await owner.send(
      "POST",
      `/api/access-tokens/${made.id}/revoke`,
    );
    const second = await owner.send(
      "POST",
      `/api/access-tokens/${made.id}/revoke`,
    );
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(await first.json());
    const listed = await owner.send("GET", "/api/access-tokens");
    expect(((await listed.json()) as { items: unknown[] }).items).toEqual([]);
  });

  it("shows each person only their own tokens", async () => {
    const one = await person("Lou");
    const two = await person("Moa");
    await one.createToken({ name: "Lou's" });
    await two.createToken({ name: "Moa's" });
    for (const [who, name] of [
      [one, "Lou's"],
      [two, "Moa's"],
    ] as const) {
      const listed = await who.send("GET", "/api/access-tokens");
      const items = ((await listed.json()) as { items: { name: string }[] })
        .items;
      expect(items.map((item) => item.name)).toEqual([name]);
    }
  });
});
