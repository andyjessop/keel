import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestDatabase,
  insertUser,
  type TestDatabase,
} from "../../testing/database.ts";
import { notebookMembers } from "../notebooks/public.ts";
import type { Actor } from "../session/public.ts";
import type { Database } from "./deps.ts";
import {
  archiveNote,
  createNote,
  getNote,
  listNotes,
  type NotesDeps,
  renameNote,
} from "./public.ts";
import { commandReceipts, notes } from "./schema.ts";

let database: TestDatabase;
let counter = 0;

beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.dispose());

const T0 = Date.UTC(2026, 11, 1, 10, 0, 0);

function depsAt(now: number, db: Database = database.db): NotesDeps {
  return {
    db,
    now: () => now,
    newNoteId: () => `note_${++counter}`,
    newEventId: () => crypto.randomUUID(),
  };
}

async function newActor(): Promise<Actor> {
  const id = `user_${++counter}`;
  await insertUser(database.db, id);
  return { userId: id, name: id };
}

const command = () => crypto.randomUUID();

async function created(actor: Actor, title = "Apples", body = "Pick some.") {
  const outcome = await createNote(depsAt(T0), actor, {
    commandId: command(),
    title,
    body,
  });
  if (!outcome.ok) {
    throw new Error(`create refused: ${outcome.refusal.code}`);
  }
  return outcome.receipt;
}

const receiptCount = async (actor: Actor) =>
  (
    await database.db
      .select()
      .from(commandReceipts)
      .where(eq(commandReceipts.actorId, actor.userId))
  ).length;

describe("create then read", () => {
  it("stores the note and returns it as a snapshot at revision 1", async () => {
    const actor = await newActor();
    const commandId = command();
    const outcome = await createNote(depsAt(T0), actor, {
      commandId,
      title: "Apples",
      body: "Pick some from the orchard.",
    });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) {
      return;
    }
    expect(outcome.receipt).toMatchObject({ commandId, revision: 1 });

    const read = await getNote(depsAt(T0), actor, {
      noteId: outcome.receipt.noteId,
    });
    expect(read).toEqual({
      ok: true,
      snapshot: {
        note: {
          id: outcome.receipt.noteId,
          title: "Apples",
          body: "Pick some from the orchard.",
          archived: false,
          updatedAt: "2026-12-01T10:00:00.000Z",
        },
        revision: 1,
      },
    });
  });

  it("puts the note in the actor's personal notebook as its owner", async () => {
    const actor = await newActor();
    const receipt = await created(actor);
    const [row] = await database.db
      .select()
      .from(notes)
      .where(eq(notes.id, receipt.noteId));
    const [member] = await database.db
      .select()
      .from(notebookMembers)
      .where(
        and(
          eq(notebookMembers.notebookId, row?.notebookId ?? ""),
          eq(notebookMembers.userId, actor.userId),
        ),
      );
    expect(member?.role).toBe("owner");
  });
});

describe("replay after a lost response", () => {
  it("returns the original receipt and stores one note", async () => {
    const actor = await newActor();
    const input = { commandId: command(), title: "Once", body: "" };
    const first = await createNote(depsAt(T0), actor, input);
    const second = await createNote(depsAt(T0 + 5000), actor, input);
    expect(second).toEqual(first);

    const page = await listNotes(depsAt(T0), actor, { limit: 20 });
    expect(page.ok && page.page.items).toHaveLength(1);
    expect(await receiptCount(actor)).toBe(1);
  });

  it("returns the original receipt even after the note has moved on", async () => {
    const actor = await newActor();
    const receipt = await created(actor);
    const renameInput = {
      noteId: receipt.noteId,
      commandId: command(),
      expectedRevision: 1,
      title: "Renamed",
    };
    const first = await renameNote(depsAt(T0 + 1000), actor, renameInput);
    await renameNote(depsAt(T0 + 2000), actor, {
      ...renameInput,
      commandId: command(),
      expectedRevision: 2,
      title: "Renamed again",
    });
    // The first response was lost; the client retries with the same key and
    // the revision it originally sent.
    const retry = await renameNote(depsAt(T0 + 3000), actor, renameInput);
    expect(retry).toEqual(first);
    expect(retry.ok && retry.receipt.revision).toBe(2);
  });

  it("settles two simultaneous requests with one key into one note", async () => {
    const actor = await newActor();
    const input = { commandId: command(), title: "Race", body: "" };
    const [a, b] = await Promise.all([
      createNote(depsAt(T0), actor, input),
      createNote(depsAt(T0), actor, input),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect(a).toEqual(b);
    const page = await listNotes(depsAt(T0), actor, { limit: 20 });
    expect(page.ok && page.page.items).toHaveLength(1);
  });
});

describe("one key, different input", () => {
  it("refuses a create whose title or body changed", async () => {
    const actor = await newActor();
    const commandId = command();
    await createNote(depsAt(T0), actor, { commandId, title: "A", body: "x" });
    for (const changed of [
      { title: "B", body: "x" },
      { title: "A", body: "y" },
    ]) {
      expect(
        await createNote(depsAt(T0), actor, { commandId, ...changed }),
      ).toEqual({ ok: false, refusal: { code: "command_id_reused" } });
    }
    expect(await receiptCount(actor)).toBe(1);
  });

  it("refuses a rename whose title or expected revision changed", async () => {
    const actor = await newActor();
    const { noteId } = await created(actor);
    const commandId = command();
    const base = { noteId, commandId, expectedRevision: 1, title: "New" };
    expect((await renameNote(depsAt(T0), actor, base)).ok).toBe(true);
    for (const changed of [{ title: "Other" }, { expectedRevision: 2 }]) {
      expect(
        await renameNote(depsAt(T0), actor, { ...base, ...changed }),
      ).toEqual({ ok: false, refusal: { code: "command_id_reused" } });
    }
  });
});

describe("concurrency and the revision guard", () => {
  it("refuses a stale revision and changes nothing", async () => {
    const actor = await newActor();
    const { noteId } = await created(actor);
    await renameNote(depsAt(T0 + 1000), actor, {
      noteId,
      commandId: command(),
      expectedRevision: 1,
      title: "Second",
    });
    const stale = await renameNote(depsAt(T0 + 2000), actor, {
      noteId,
      commandId: command(),
      expectedRevision: 1,
      title: "Lost update",
    });
    expect(stale).toEqual({
      ok: false,
      refusal: { code: "revision_conflict" },
    });
    const read = await getNote(depsAt(T0), actor, { noteId });
    expect(read.ok && read.snapshot).toMatchObject({
      note: { title: "Second" },
      revision: 2,
    });
  });

  it("writes no receipt when the guarded update matches no rows", async () => {
    const actor = await newActor();
    const { noteId } = await created(actor);
    const before = await receiptCount(actor);
    const commandId = command();
    const outcome = await renameNote(depsAt(T0), actor, {
      noteId,
      commandId,
      expectedRevision: 7,
      title: "Never",
    });
    expect(outcome.ok).toBe(false);
    expect(await receiptCount(actor)).toBe(before);
    const stray = await database.db
      .select()
      .from(commandReceipts)
      .where(eq(commandReceipts.commandId, commandId));
    expect(stray).toEqual([]);
  });

  it("writes no receipt when another writer wins between our check and our batch", async () => {
    // The trap: after the other writer's commit the note is at exactly the
    // revision our update would have produced, so a receipt guarded only by
    // the note's revision would wrongly look like success.
    const actor = await newActor();
    const { noteId } = await created(actor);
    const d1 = database.db.$client;
    const racingClient = new Proxy(d1, {
      get(target, property) {
        if (property === "batch") {
          return async (statements: never) => {
            await database.db
              .update(notes)
              .set({
                title: "Winner",
                revision: sql`${notes.revision} + 1`,
                lastEventId: "someone-else",
              })
              .where(eq(notes.id, noteId));
            return target.batch(statements);
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const racing = new Proxy(database.db, {
      get(target, property, receiver) {
        return property === "$client"
          ? racingClient
          : Reflect.get(target, property, receiver);
      },
    });
    const commandId = command();
    const outcome = await renameNote(depsAt(T0, racing), actor, {
      noteId,
      commandId,
      expectedRevision: 1,
      title: "Loser",
    });
    expect(outcome).toEqual({
      ok: false,
      refusal: { code: "revision_conflict" },
    });
    const receipts = await database.db
      .select()
      .from(commandReceipts)
      .where(eq(commandReceipts.commandId, commandId));
    expect(receipts).toEqual([]);
    const [row] = await database.db
      .select()
      .from(notes)
      .where(eq(notes.id, noteId));
    expect(row).toMatchObject({ title: "Winner", revision: 2 });
  });

  it("lets only one of two writers at the same revision win", async () => {
    const actor = await newActor();
    const { noteId } = await created(actor);
    const outcomes = await Promise.all(
      ["One", "Two"].map((title) =>
        renameNote(depsAt(T0), actor, {
          noteId,
          commandId: command(),
          expectedRevision: 1,
          title,
        }),
      ),
    );
    expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1);
    expect(outcomes.filter((outcome) => !outcome.ok)).toEqual([
      { ok: false, refusal: { code: "revision_conflict" } },
    ]);
  });

  it("refuses to change an archived note, and says so before the revision", async () => {
    const actor = await newActor();
    const { noteId } = await created(actor);
    const archived = await archiveNote(depsAt(T0 + 1000), actor, {
      noteId,
      commandId: command(),
      expectedRevision: 1,
    });
    expect(archived.ok && archived.receipt.revision).toBe(2);

    for (const attempt of [
      renameNote(depsAt(T0), actor, {
        noteId,
        commandId: command(),
        expectedRevision: 2,
        title: "Nope",
      }),
      archiveNote(depsAt(T0), actor, {
        noteId,
        commandId: command(),
        expectedRevision: 2,
      }),
      renameNote(depsAt(T0), actor, {
        noteId,
        commandId: command(),
        expectedRevision: 1,
        title: "Stale and archived",
      }),
    ]) {
      expect(await attempt).toEqual({
        ok: false,
        refusal: { code: "note_archived" },
      });
    }
    const read = await getNote(depsAt(T0), actor, { noteId });
    expect(read.ok && read.snapshot.note.archived).toBe(true);
  });
});

describe("access", () => {
  it("answers another signed-in user's read and write exactly like a missing note", async () => {
    const owner = await newActor();
    const other = await newActor();
    const { noteId } = await created(owner);
    const missing = { ok: false, refusal: { code: "not_found" } };

    expect(await getNote(depsAt(T0), other, { noteId })).toEqual(missing);
    expect(await getNote(depsAt(T0), other, { noteId: "nope" })).toEqual(
      missing,
    );
    const commandId = command();
    expect(
      await renameNote(depsAt(T0), other, {
        noteId,
        commandId,
        expectedRevision: 1,
        title: "Hijack",
      }),
    ).toEqual(missing);
    expect(
      await archiveNote(depsAt(T0), other, {
        noteId,
        commandId: command(),
        expectedRevision: 1,
      }),
    ).toEqual(missing);
    expect(await receiptCount(other)).toBe(0);
    const read = await getNote(depsAt(T0), owner, { noteId });
    expect(read.ok && read.snapshot.note.title).toBe("Apples");
  });

  it("keeps another user's replay of the same key out of the owner's receipt", async () => {
    const owner = await newActor();
    const other = await newActor();
    const commandId = command();
    const input = { commandId, title: "Mine", body: "" };
    const first = await createNote(depsAt(T0), owner, input);
    const second = await createNote(depsAt(T0), other, input);
    expect(first.ok && second.ok).toBe(true);
    expect(first.ok && second.ok && first.receipt.noteId).not.toBe(
      second.ok && second.receipt.noteId,
    );
    expect(
      (
        await getNote(depsAt(T0), other, {
          noteId: (first as { receipt: { noteId: string } }).receipt.noteId,
        })
      ).ok,
    ).toBe(false);
  });

  it("does not let a cached receipt bypass a revoked membership", async () => {
    const actor = await newActor();
    const createInput = { commandId: command(), title: "Secret", body: "" };
    const made = await createNote(depsAt(T0), actor, createInput);
    expect(made.ok).toBe(true);
    if (!made.ok) {
      return;
    }
    const renameInput = {
      noteId: made.receipt.noteId,
      commandId: command(),
      expectedRevision: 1,
      title: "Changed",
    };
    expect((await renameNote(depsAt(T0), actor, renameInput)).ok).toBe(true);

    await database.db
      .delete(notebookMembers)
      .where(eq(notebookMembers.userId, actor.userId));

    const gone = { ok: false, refusal: { code: "not_found" } };
    expect(await renameNote(depsAt(T0), actor, renameInput)).toEqual(gone);
    expect(await createNote(depsAt(T0), actor, createInput)).toEqual(gone);
  });
});

/** Follows next cursors from the first page, returning the items of each page. */
async function walk(actor: Actor, limit: number) {
  const pages: { id: string }[][] = [];
  let cursor: string | undefined;
  do {
    const outcome = await listNotes(depsAt(T0), actor, { limit, cursor });
    if (!outcome.ok) {
      throw new Error("list refused");
    }
    pages.push(outcome.page.items);
    cursor = outcome.page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return pages;
}

describe("listing", () => {
  it("pages by (updatedAt desc, id desc) with a tie and a last page", async () => {
    const actor = await newActor();
    const tie = T0 + 60_000;
    const ids: string[] = [];
    for (const [index, stamp] of [T0, tie, tie, tie, T0 + 120_000].entries()) {
      const outcome = await createNote(depsAt(stamp), actor, {
        commandId: command(),
        title: `Note ${index}`,
        body: "body is not listed",
      });
      ids.push(outcome.ok ? outcome.receipt.noteId : "");
    }
    // Expected: the newest, then the three tied by descending id, then the oldest.
    const tied = ids.slice(1, 4).sort().reverse();

    const pages = await walk(actor, 2);
    expect(pages.map((page) => page.length)).toEqual([2, 2, 1]);
    expect(pages.flat().map((item) => item.id)).toEqual([
      ids[4],
      ...tied,
      ids[0],
    ]);
    for (const item of pages.flat()) {
      expect(item).not.toHaveProperty("body");
    }
  });

  it("returns an exact page boundary without a dangling next cursor", async () => {
    const actor = await newActor();
    await created(actor);
    await created(actor);
    const outcome = await listNotes(depsAt(T0), actor, { limit: 2 });
    expect(outcome.ok && outcome.page.nextCursor).toBeNull();
  });

  it("lists only the actor's active notes", async () => {
    const actor = await newActor();
    const other = await newActor();
    const keep = await created(actor, "Keep");
    const drop = await created(actor, "Drop");
    await created(other, "Theirs");
    await archiveNote(depsAt(T0 + 1), actor, {
      noteId: drop.noteId,
      commandId: command(),
      expectedRevision: 1,
    });
    const outcome = await listNotes(depsAt(T0), actor, { limit: 20 });
    expect(outcome.ok && outcome.page.items.map((item) => item.id)).toEqual([
      keep.noteId,
    ]);
  });

  it("refuses a cursor it did not issue, and one is no way to see other notes", async () => {
    const actor = await newActor();
    expect(
      await listNotes(depsAt(T0), actor, { limit: 5, cursor: "junk" }),
    ).toEqual({
      ok: false,
      refusal: { code: "invalid_cursor" },
    });
    // A well-formed cursor from nowhere starts mid-list of the actor's own notes.
    const other = await newActor();
    await created(other, "Theirs");
    const forged = btoa(
      JSON.stringify({ v: 1, scope: "active", updatedAt: T0 + 1e9, id: "zzz" }),
    ).replaceAll("=", "");
    const outcome = await listNotes(depsAt(T0), actor, {
      limit: 5,
      cursor: forged,
    });
    expect(outcome.ok && outcome.page.items).toEqual([]);
  });
});
