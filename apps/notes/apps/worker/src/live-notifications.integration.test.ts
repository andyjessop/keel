import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "./app.ts";
import { TestBrowser } from "./testing/browser.ts";
import { createTestDatabase, type TestDatabase } from "./testing/database.ts";

/**
 * Which writes tell a notebook's object, and which don't. The object is a
 * recording double here (Node has no Durable Objects), so these tests prove
 * the Worker side: a committed change is announced once its response is
 * decided, a refusal is not, and removing a member goes through the object
 * only when the owner asks. What the object does with a notification is
 * proved in `notebook-object.integration.test.ts`.
 */
let database: TestDatabase;
let counter = 0;

beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.dispose());

async function person(name: string) {
  const http = new TestBrowser(createApp(), database.env);
  const reply = await http.signUp(name, `${name}${++counter}@example.test`);
  expect(reply.status).toBe(201);
  const body = reply.body as { user: { id: string } };
  const notebooks = await http.get("/api/notebooks");
  const notebookId =
    (notebooks.body as { items: { id: string }[] }).items[0]?.id ?? "";
  return {
    http,
    id: body.user.id,
    notebookId,
    email: `${name}${counter}@example.test`,
  };
}

const key = (): string => crypto.randomUUID();

describe("telling the notebook's object about a commit", () => {
  it("announces a created, renamed and archived note with the notebook's revision, and a member added", async () => {
    const owner = await person("Olive");
    const mel = await person("Mel");
    database.objectCalls.length = 0;

    const made = await owner.http.post("/api/notes", {
      json: { title: "A", body: "" },
      key: key(),
    });
    expect(made.status).toBe(201);
    const { noteId } = made.body as { noteId: string };
    await owner.http.settled();
    expect(database.objectCalls).toEqual([
      { kind: "notifyChanged", notebookId: owner.notebookId, revision: 1 },
    ]);

    const rename = await owner.http.post(`/api/notes/${noteId}/rename`, {
      json: { expectedRevision: 1, title: "B" },
      key: key(),
    });
    expect(rename.status).toBe(200);
    await owner.http.settled();
    expect(database.objectCalls.at(-1)).toEqual({
      kind: "notifyChanged",
      notebookId: owner.notebookId,
      revision: 2,
    });

    const members = await owner.http.get(
      `/api/notebooks/${owner.notebookId}/members`,
    );
    const share = await owner.http.post(
      `/api/notebooks/${owner.notebookId}/members`,
      {
        json: {
          email: mel.email,
          expectedRevision: (members.body as { membersRevision: number })
            .membersRevision,
        },
        key: key(),
      },
    );
    expect(share.status).toBe(200);
    await owner.http.settled();
    expect(database.objectCalls.at(-1)?.revision).toBe(3);

    const archive = await mel.http.post(`/api/notes/${noteId}/archive`, {
      json: { expectedRevision: 2 },
      key: key(),
    });
    expect(archive.status).toBe(200);
    await mel.http.settled();
    expect(database.objectCalls.at(-1)).toEqual({
      kind: "notifyChanged",
      notebookId: owner.notebookId,
      revision: 4,
    });
  });

  it("announces nothing for a refusal", async () => {
    const owner = await person("Olive");
    const stranger = await person("Sam");
    const made = await owner.http.post("/api/notes", {
      json: { title: "A", body: "" },
      key: key(),
    });
    const { noteId } = made.body as { noteId: string };
    await owner.http.settled();
    database.objectCalls.length = 0;

    const stale = await owner.http.post(`/api/notes/${noteId}/rename`, {
      json: { expectedRevision: 99, title: "B" },
      key: key(),
    });
    expect(stale.status).toBe(409);
    const outsider = await stranger.http.post(`/api/notes/${noteId}/rename`, {
      json: { expectedRevision: 1, title: "B" },
      key: key(),
    });
    expect(outsider.status).toBe(404);
    await owner.http.settled();
    await stranger.http.settled();
    expect(database.objectCalls).toEqual([]);
  });
});

describe("removing a member goes through the notebook's object", () => {
  it("lets the object remove the member when the owner asks, and does not involve it for anyone else", async () => {
    const owner = await person("Olive");
    const mel = await person("Mel");
    const xena = await person("Xena");
    for (const who of [mel, xena]) {
      const members = await owner.http.get(
        `/api/notebooks/${owner.notebookId}/members`,
      );
      const shared = await owner.http.post(
        `/api/notebooks/${owner.notebookId}/members`,
        {
          json: {
            email: who.email,
            expectedRevision: (members.body as { membersRevision: number })
              .membersRevision,
          },
          key: key(),
        },
      );
      expect(shared.status).toBe(200);
    }
    await owner.http.settled();
    database.objectCalls.length = 0;

    // A member who is not the owner is refused by the operation itself, and the object never hears of it.
    const members = await owner.http.get(
      `/api/notebooks/${owner.notebookId}/members`,
    );
    const revision = (members.body as { membersRevision: number })
      .membersRevision;
    const refused = await mel.http.post(
      `/api/notebooks/${owner.notebookId}/members/${xena.id}/remove`,
      { json: { expectedRevision: revision }, key: key() },
    );
    expect(refused.status).toBe(403);
    expect(database.objectCalls).toEqual([]);

    const removed = await owner.http.post(
      `/api/notebooks/${owner.notebookId}/members/${xena.id}/remove`,
      { json: { expectedRevision: revision }, key: key() },
    );
    expect(removed.status).toBe(200);
    expect(database.objectCalls).toEqual([
      { kind: "revokeMember", notebookId: owner.notebookId },
    ]);
    const after = await xena.http.get(
      `/api/notebooks/${owner.notebookId}/notes`,
    );
    expect(after.status).toBe(404);
  });
});
