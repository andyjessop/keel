import { describe, expect, it } from "vitest";

import { createNote, listNotes, noteLines } from "./notes.ts";
import { ada, fakeServer, json, problem } from "./testing.ts";

const apples = {
  id: "n1",
  title: "Apples",
  archived: false,
  updatedAt: "2026-11-01T10:00:00.000Z",
  revision: 1,
};
const receipt = {
  commandId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a10",
  eventId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a11",
  revision: 1,
  noteId: "n9",
};

describe("notes list", () => {
  it("prints each note and says when there are more", async () => {
    const { server } = fakeServer({
      "GET /api/notes?limit=1": [json({ items: [apples], nextCursor: "next" })],
    });

    expect(noteLines(await listNotes(server, "token-1", 1))).toEqual([
      "2026-11-01  Apples",
      "There are more notes. Ask for more with --limit.",
    ]);
  });

  it("says when there are none", () => {
    expect(noteLines({ items: [], nextCursor: null })).toEqual([
      "You have no notes yet.",
    ]);
  });

  it("keeps a title from driving the terminal", () => {
    const [line] = noteLines({
      items: [{ ...apples, title: "\u001b[2JApples" }],
      nextCursor: null,
    });

    expect(line).toBe("2026-11-01   [2JApples");
  });

  it("shows the server's sentence and request id when refused", async () => {
    const { server } = fakeServer({
      "GET /api/notes?limit=20": [
        problem(500, "internal_error", "Something went wrong."),
      ],
    });

    await expect(listNotes(server, "token-1", 20)).rejects.toThrow(
      "Something went wrong. (request req-1)",
    );
  });
});

describe("notes create", () => {
  it("writes with the CSRF token and a command id", async () => {
    const { server, sent } = fakeServer({
      "GET /api/session": [ada()],
      "POST /api/notes": [json(receipt, 201)],
    });

    await expect(
      createNote(server, "token-1", { title: "Pears", body: "" }),
    ).resolves.toEqual(receipt);

    const write = sent[1];
    expect(write?.body).toEqual({ title: "Pears", body: "" });
    expect(write?.headers.get("authorization")).toBe("Bearer token-1");
    expect(write?.headers.get("x-csrf-token")).toBe("csrf-1");
    expect(write?.headers.get("idempotency-key")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("refuses an empty title before sending anything", async () => {
    const { server, sent } = fakeServer({});

    await expect(
      createNote(server, "token-1", { title: "", body: "" }),
    ).rejects.toThrow("Check the title");
    expect(sent).toEqual([]);
  });

  it("says the outcome is unknown when the answer is lost", async () => {
    const { server } = fakeServer({
      "GET /api/session": [ada()],
      "POST /api/notes": ["unreachable"],
    });

    await expect(
      createNote(server, "token-1", { title: "Pears", body: "" }),
    ).rejects.toThrow("may or may not have been created");
  });
});
