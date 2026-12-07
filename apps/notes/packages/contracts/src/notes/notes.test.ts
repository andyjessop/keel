import { describe, expect, it } from "vitest";

import {
  archiveFromHttp,
  createFromHttp,
  createInput,
  listFromHttp,
  note,
  noteListItem,
  notePage,
  PAGE_SIZE_DEFAULT,
  PAGE_SIZE_MAX,
  renameFromHttp,
  renameInput,
  snapshot,
} from "./public.ts";

const commandId = "6f1c7a52-2b9e-4f59-9a39-3f0f0d9a5c11";
const headers = { "x-csrf-token": "t", "idempotency-key": commandId };

describe("note shapes", () => {
  it("trims titles and bounds title and body", () => {
    const parsed = createInput.parse({
      commandId,
      title: "  Apples  ",
      body: "",
    });
    expect(parsed.title).toBe("Apples");
    expect(
      createInput.safeParse({ commandId, title: "   ", body: "" }).success,
    ).toBe(false);
    expect(
      createInput.safeParse({ commandId, title: "x".repeat(201), body: "" })
        .success,
    ).toBe(false);
    expect(
      createInput.safeParse({
        commandId,
        title: "x",
        body: "b".repeat(20_001),
      }).success,
    ).toBe(false);
    expect(
      createInput.safeParse({
        commandId,
        title: "x",
        body: "b".repeat(20_000),
      }).success,
    ).toBe(true);
  });

  it("rejects unknown fields so a client cannot claim an owner", () => {
    expect(
      createInput.safeParse({
        commandId,
        title: "x",
        body: "",
        ownerId: "someone",
      }).success,
    ).toBe(false);
  });

  it("keeps the list item free of the body", () => {
    const item = {
      id: "n1",
      title: "t",
      archived: false,
      updatedAt: "2026-12-01T10:00:00.000Z",
      revision: 1,
    };
    expect(noteListItem.safeParse(item).success).toBe(true);
    expect(noteListItem.safeParse({ ...item, body: "x" }).success).toBe(false);
    const { revision: _revision, ...detail } = item;
    expect(note.safeParse({ ...detail, body: "x" }).success).toBe(true);
  });

  it("requires a non-negative integer revision and an ISO instant", () => {
    const base = {
      id: "n1",
      title: "t",
      body: "",
      archived: false,
      updatedAt: "2026-12-01T10:00:00.000Z",
    };
    expect(snapshot.safeParse({ note: base, revision: 0 }).success).toBe(true);
    expect(snapshot.safeParse({ note: base, revision: -1 }).success).toBe(
      false,
    );
    expect(snapshot.safeParse({ note: base, revision: 1.5 }).success).toBe(
      false,
    );
    expect(
      snapshot.safeParse({
        note: { ...base, updatedAt: "yesterday" },
        revision: 1,
      }).success,
    ).toBe(false);
  });

  it("rejects an opaque id that could escape a path", () => {
    expect(
      renameInput.safeParse({
        noteId: "../x",
        commandId,
        expectedRevision: 1,
        title: "t",
      }).success,
    ).toBe(false);
  });

  it("bounds the page", () => {
    expect(notePage.safeParse({ items: [], nextCursor: null }).success).toBe(
      true,
    );
    expect(PAGE_SIZE_DEFAULT).toBeLessThanOrEqual(PAGE_SIZE_MAX);
  });
});

describe("http to command", () => {
  it("builds each command from path, headers and body", () => {
    expect(createFromHttp(headers, { title: "T", body: "B" })).toEqual({
      commandId,
      title: "T",
      body: "B",
    });
    expect(
      renameFromHttp({ noteId: "n1" }, headers, {
        expectedRevision: 3,
        title: "New",
      }),
    ).toEqual({ noteId: "n1", commandId, expectedRevision: 3, title: "New" });
    expect(
      archiveFromHttp({ noteId: "n1" }, headers, { expectedRevision: 3 }),
    ).toEqual({ noteId: "n1", commandId, expectedRevision: 3 });
  });

  it("applies the default page size", () => {
    expect(listFromHttp({})).toEqual({
      limit: PAGE_SIZE_DEFAULT,
      cursor: undefined,
    });
    expect(listFromHttp({ limit: 5, cursor: "abc" })).toEqual({
      limit: 5,
      cursor: "abc",
    });
  });

  it("names the notebook only on the notebook-scoped routes", () => {
    const path = { notebookId: "personal-u1" };
    expect(createFromHttp(headers, { title: "T", body: "B" }, path)).toEqual({
      commandId,
      notebookId: "personal-u1",
      title: "T",
      body: "B",
    });
    expect(listFromHttp({ limit: 5 }, path)).toEqual({
      notebookId: "personal-u1",
      limit: 5,
      cursor: undefined,
    });
    // Without a path, the notebook is left out and the Worker means the personal one.
    expect(listFromHttp({ limit: 5 })).not.toHaveProperty("notebookId", "x");
  });
});
