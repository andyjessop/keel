import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "./app.ts";
import {
  addMember,
  listMembers,
  listNotebooks,
  personalNotebookId,
  removeMember,
} from "./modules/notebooks/public.ts";
import {
  notebookMembers,
  notebookReceipts,
  notebooks,
} from "./modules/notebooks/schema.ts";
import {
  archiveNote,
  createNote,
  getNote,
  listNotes,
  type NotesDeps,
  renameNote,
} from "./modules/notes/public.ts";
import type { Actor } from "./modules/session/public.ts";
import { TestBrowser } from "./testing/browser.ts";
import {
  createTestDatabase,
  insertUser,
  type TestDatabase,
} from "./testing/database.ts";

let database: TestDatabase;
let counter = 0;

beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.dispose());

const T0 = Date.UTC(2026, 11, 1, 10, 0, 0);

function depsAt(now = T0, db = database.db): NotesDeps {
  return {
    db,
    now: () => now,
    newNoteId: () => `note_${++counter}`,
    newEventId: () => crypto.randomUUID(),
  };
}

const command = (): string => crypto.randomUUID();

async function newActor(): Promise<Actor> {
  const id = `user${++counter}`;
  await insertUser(database.db, id);
  return { userId: id, name: id };
}
const emailOf = (actor: Actor): string => `${actor.userId}@example.test`;

/** An owner whose personal notebook exists, as it does once the app has listed it. */
async function newOwner(): Promise<{ owner: Actor; notebookId: string }> {
  const owner = await newActor();
  await listNotebooks(depsAt(), owner, {});
  return { owner, notebookId: personalNotebookId(owner) };
}

async function stateOf(notebookId: string) {
  const [row] = await database.db
    .select({
      revision: notebooks.revision,
      membersRevision: notebooks.membersRevision,
    })
    .from(notebooks)
    .where(eq(notebooks.id, notebookId));
  if (row === undefined) {
    throw new Error(`no notebook ${notebookId}`);
  }
  return row;
}

async function membersOf(notebookId: string) {
  const outcome = await listMembers(depsAt(), await ownerOf(notebookId), {
    notebookId,
  });
  if (!outcome.ok) {
    throw new Error("members refused");
  }
  return outcome.members;
}
async function ownerOf(notebookId: string): Promise<Actor> {
  const userId = notebookId.replace("personal-", "");
  return { userId, name: userId };
}

async function share(
  owner: Actor,
  notebookId: string,
  member: Actor,
  email = emailOf(member),
) {
  const { membersRevision } = await membersOf(notebookId);
  return addMember(depsAt(), owner, {
    notebookId,
    commandId: command(),
    expectedRevision: membersRevision,
    email,
  });
}

async function created(actor: Actor, notebookId: string, title = "Apples") {
  const outcome = await createNote(depsAt(), actor, {
    commandId: command(),
    notebookId,
    title,
    body: "Pick some.",
  });
  if (!outcome.ok) {
    throw new Error(`create refused: ${outcome.refusal.code}`);
  }
  return outcome.receipt;
}

const receiptRows = async (commandId: string) =>
  database.db
    .select()
    .from(notebookReceipts)
    .where(eq(notebookReceipts.commandId, commandId));

const notFound = { ok: false, refusal: { code: "not_found" } };

describe("listing notebooks", () => {
  it("creates a person's personal notebook the first time and lists it first", async () => {
    const owner = await newActor();
    const first = await listNotebooks(depsAt(), owner, {});
    expect(first).toEqual({
      ok: true,
      notebooks: {
        items: [
          {
            id: personalNotebookId(owner),
            name: `${owner.name}'s notes`,
            role: "owner",
            personal: true,
            revision: 0,
          },
        ],
      },
    });
    expect(await listNotebooks(depsAt(), owner, {})).toEqual(first);
  });

  it("lists the personal notebook before shared ones, and only the ones the person belongs to", async () => {
    const { owner, notebookId } = await newOwner();
    const friend = await newActor();
    const stranger = await newOwner();
    await listNotebooks(depsAt(), friend, {});
    expect((await share(owner, notebookId, friend)).ok).toBe(true);

    const outcome = await listNotebooks(depsAt(), friend, {});
    expect(outcome.notebooks.items.map((item) => [item.id, item.role])).toEqual(
      [
        [personalNotebookId(friend), "owner"],
        [notebookId, "member"],
      ],
    );
    expect(
      outcome.notebooks.items.some((item) => item.id === stranger.notebookId),
    ).toBe(false);
  });
});

describe("sharing a notebook", () => {
  it("lets a member read and write its notes, and the owner see what the member wrote", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    const apples = await created(owner, notebookId, "Apples");

    // The email is matched without regard to case.
    const shared = await share(
      owner,
      notebookId,
      member,
      emailOf(member).toUpperCase(),
    );
    expect(shared.ok).toBe(true);

    const page = await listNotes(depsAt(), member, { notebookId, limit: 20 });
    expect(page.ok && page.page.items.map((item) => item.id)).toEqual([
      apples.noteId,
    ]);
    const read = await getNote(depsAt(), member, { noteId: apples.noteId });
    expect(read.ok && read.snapshot.note.title).toBe("Apples");

    const pears = await created(member, notebookId, "Pears");
    const renamed = await renameNote(depsAt(T0 + 1000), member, {
      noteId: apples.noteId,
      commandId: command(),
      expectedRevision: 1,
      title: "Apples and more",
    });
    expect(renamed.ok).toBe(true);
    const archived = await archiveNote(depsAt(T0 + 2000), member, {
      noteId: pears.noteId,
      commandId: command(),
      expectedRevision: 1,
    });
    expect(archived.ok).toBe(true);

    const ownersView = await listNotes(depsAt(), owner, {
      notebookId,
      limit: 20,
    });
    expect(
      ownersView.ok && ownersView.page.items.map((item) => item.title),
    ).toEqual(["Apples and more"]);
  });

  it("keeps a member's personal notebook and the owner's separate", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    await created(owner, notebookId, "Owner only");
    await share(owner, notebookId, member);
    // Listing without a notebook means the caller's own personal one.
    const own = await listNotes(depsAt(), member, { limit: 20 });
    expect(own.ok && own.page.items).toEqual([]);
    await created(member, personalNotebookId(member), "Mine");
    const ownersPersonal = await listNotes(depsAt(), owner, { limit: 20 });
    expect(
      ownersPersonal.ok && ownersPersonal.page.items.map((i) => i.title),
    ).toEqual(["Owner only"]);
  });

  it("lists members by name and role, with no email address anywhere", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    await share(owner, notebookId, member);
    const outcome = await listMembers(depsAt(), member, { notebookId });
    expect(outcome.ok && outcome.members.members).toEqual([
      { userId: owner.userId, name: owner.name, role: "owner" },
      { userId: member.userId, name: member.name, role: "member" },
    ]);
    expect(JSON.stringify(outcome)).not.toContain("@");
  });

  it("refuses an email with no account, and a person who already belongs", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    const { membersRevision } = await membersOf(notebookId);
    const ghost = await addMember(depsAt(), owner, {
      notebookId,
      commandId: command(),
      expectedRevision: membersRevision,
      email: "nobody@example.test",
    });
    expect(ghost).toEqual({ ok: false, refusal: { code: "not_a_user" } });

    expect((await share(owner, notebookId, member)).ok).toBe(true);
    expect(await share(owner, notebookId, member)).toEqual({
      ok: false,
      refusal: { code: "already_member" },
    });
    // The owner is already a member of their own notebook.
    expect(await share(owner, notebookId, owner)).toEqual({
      ok: false,
      refusal: { code: "already_member" },
    });
  });

  it("refuses a stale members revision, but a teammate's note does not make it stale", async () => {
    const { owner, notebookId } = await newOwner();
    const [first, second] = [await newActor(), await newActor()];
    const { membersRevision } = await membersOf(notebookId);
    await created(owner, notebookId);
    // A note was written: the notebook moved on, the member list did not.
    expect(
      (
        await addMember(depsAt(), owner, {
          notebookId,
          commandId: command(),
          expectedRevision: membersRevision,
          email: emailOf(first),
        })
      ).ok,
    ).toBe(true);
    // Now the member list has moved on, so the same revision is stale.
    expect(
      await addMember(depsAt(), owner, {
        notebookId,
        commandId: command(),
        expectedRevision: membersRevision,
        email: emailOf(second),
      }),
    ).toEqual({ ok: false, refusal: { code: "revision_conflict" } });
  });
});

describe("who may manage membership", () => {
  it("answers a member who tries to add or remove people with forbidden, and changes nothing", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    const other = await newActor();
    await share(owner, notebookId, member);
    await share(owner, notebookId, other);
    const before = await stateOf(notebookId);
    const { membersRevision } = await membersOf(notebookId);

    const addKey = command();
    const removeKey = command();
    expect(
      await addMember(depsAt(), member, {
        notebookId,
        commandId: addKey,
        expectedRevision: membersRevision,
        email: emailOf(await newActor()),
      }),
    ).toEqual({ ok: false, refusal: { code: "forbidden" } });
    expect(
      await removeMember(depsAt(), member, {
        notebookId,
        commandId: removeKey,
        expectedRevision: membersRevision,
        userId: other.userId,
      }),
    ).toEqual({ ok: false, refusal: { code: "forbidden" } });

    expect(await stateOf(notebookId)).toEqual(before);
    expect(await receiptRows(addKey)).toEqual([]);
    expect(await receiptRows(removeKey)).toEqual([]);
    expect((await membersOf(notebookId)).members).toHaveLength(3);
  });

  it("treats a stranger exactly as it treats a notebook that does not exist", async () => {
    const { owner, notebookId } = await newOwner();
    const stranger = await newActor();
    const missing = "personal-nobody";
    for (const id of [notebookId, missing]) {
      expect(await listMembers(depsAt(), stranger, { notebookId: id })).toEqual(
        notFound,
      );
      expect(
        await addMember(depsAt(), stranger, {
          notebookId: id,
          commandId: command(),
          expectedRevision: 0,
          email: emailOf(owner),
        }),
      ).toEqual(notFound);
      expect(
        await removeMember(depsAt(), stranger, {
          notebookId: id,
          commandId: command(),
          expectedRevision: 0,
          userId: owner.userId,
        }),
      ).toEqual(notFound);
      expect(
        await listNotes(depsAt(), stranger, { notebookId: id, limit: 5 }),
      ).toEqual(notFound);
      expect(
        await createNote(depsAt(), stranger, {
          commandId: command(),
          notebookId: id,
          title: "Sneaky",
          body: "",
        }),
      ).toEqual(notFound);
    }
  });
});

describe("removing a member", () => {
  it("takes effect on the very next request, including a replayed earlier command", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    const apples = await created(owner, notebookId);
    await share(owner, notebookId, member);

    // Things the member did while they belonged.
    const createInput = {
      commandId: command(),
      notebookId,
      title: "Mine",
      body: "",
    };
    const made = await createNote(depsAt(), member, createInput);
    expect(made.ok).toBe(true);
    const renameInput = {
      noteId: apples.noteId,
      commandId: command(),
      expectedRevision: 1,
      title: "Renamed by member",
    };
    expect((await renameNote(depsAt(), member, renameInput)).ok).toBe(true);

    const { membersRevision } = await membersOf(notebookId);
    const removed = await removeMember(depsAt(), owner, {
      notebookId,
      commandId: command(),
      expectedRevision: membersRevision,
      userId: member.userId,
    });
    expect(removed.ok).toBe(true);

    expect(
      await listNotes(depsAt(), member, { notebookId, limit: 20 }),
    ).toEqual(notFound);
    expect(await getNote(depsAt(), member, { noteId: apples.noteId })).toEqual(
      notFound,
    );
    expect(
      await renameNote(depsAt(), member, {
        ...renameInput,
        commandId: command(),
        expectedRevision: 2,
      }),
    ).toEqual(notFound);
    expect(
      await createNote(depsAt(), member, {
        ...createInput,
        commandId: command(),
      }),
    ).toEqual(notFound);
    // The replays of commands that had committed must not slip past.
    expect(await createNote(depsAt(), member, createInput)).toEqual(notFound);
    expect(await renameNote(depsAt(), member, renameInput)).toEqual(notFound);
    expect(await listMembers(depsAt(), member, { notebookId })).toEqual(
      notFound,
    );

    const mine = await listNotebooks(depsAt(), member, {});
    expect(mine.notebooks.items.map((item) => item.id)).toEqual([
      personalNotebookId(member),
    ]);
    // The owner is unaffected and still sees everything.
    const ownersView = await listNotes(depsAt(), owner, {
      notebookId,
      limit: 20,
    });
    expect(ownersView.ok && ownersView.page.items).toHaveLength(2);
  });

  it("never removes the owner", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    await share(owner, notebookId, member);
    const before = await stateOf(notebookId);
    const { membersRevision } = await membersOf(notebookId);
    const commandId = command();
    expect(
      await removeMember(depsAt(), owner, {
        notebookId,
        commandId,
        expectedRevision: membersRevision,
        userId: owner.userId,
      }),
    ).toEqual({ ok: false, refusal: { code: "cannot_remove_owner" } });
    expect(await stateOf(notebookId)).toEqual(before);
    expect(await receiptRows(commandId)).toEqual([]);
    const rows = await database.db
      .select()
      .from(notebookMembers)
      .where(eq(notebookMembers.notebookId, notebookId));
    expect(rows.map((row) => row.role).sort()).toEqual(["member", "owner"]);
  });

  it("answers someone who is not a member as not found, and refuses a stale revision", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    const outsider = await newActor();
    await share(owner, notebookId, member);
    const { membersRevision } = await membersOf(notebookId);
    expect(
      await removeMember(depsAt(), owner, {
        notebookId,
        commandId: command(),
        expectedRevision: membersRevision,
        userId: outsider.userId,
      }),
    ).toEqual(notFound);
    expect(
      await removeMember(depsAt(), owner, {
        notebookId,
        commandId: command(),
        expectedRevision: membersRevision - 1,
        userId: member.userId,
      }),
    ).toEqual({ ok: false, refusal: { code: "revision_conflict" } });
    expect((await membersOf(notebookId)).members).toHaveLength(2);
  });
});

describe("replaying a membership command", () => {
  it("returns the original receipt once and bumps the revision once", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    const { membersRevision } = await membersOf(notebookId);
    const input = {
      notebookId,
      commandId: command(),
      expectedRevision: membersRevision,
      email: emailOf(member),
    };
    const first = await addMember(depsAt(), owner, input);
    const second = await addMember(depsAt(T0 + 5000), owner, input);
    expect(second).toEqual(first);
    expect(await stateOf(notebookId)).toEqual({
      revision: 1,
      membersRevision: membersRevision + 1,
    });
    expect(await receiptRows(input.commandId)).toHaveLength(1);
  });

  it("refuses the same key for a different person", async () => {
    const { owner, notebookId } = await newOwner();
    const [one, two] = [await newActor(), await newActor()];
    const { membersRevision } = await membersOf(notebookId);
    const input = {
      notebookId,
      commandId: command(),
      expectedRevision: membersRevision,
      email: emailOf(one),
    };
    expect((await addMember(depsAt(), owner, input)).ok).toBe(true);
    expect(
      await addMember(depsAt(), owner, { ...input, email: emailOf(two) }),
    ).toEqual({ ok: false, refusal: { code: "command_id_reused" } });
  });

  it("settles two simultaneous requests with one key into one membership", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    const { membersRevision } = await membersOf(notebookId);
    const input = {
      notebookId,
      commandId: command(),
      expectedRevision: membersRevision,
      email: emailOf(member),
    };
    const [a, b] = await Promise.all([
      addMember(depsAt(), owner, input),
      addMember(depsAt(), owner, input),
    ]);
    expect(a.ok && b.ok).toBe(true);
    expect(a).toEqual(b);
    expect((await membersOf(notebookId)).members).toHaveLength(2);
    expect((await stateOf(notebookId)).revision).toBe(1);
  });

  it("replays a remove for its owner, and not for someone who lost the notebook", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    await share(owner, notebookId, member);
    const { membersRevision } = await membersOf(notebookId);
    const input = {
      notebookId,
      commandId: command(),
      expectedRevision: membersRevision,
      userId: member.userId,
    };
    const first = await removeMember(depsAt(), owner, input);
    expect(first.ok).toBe(true);
    expect(await removeMember(depsAt(), owner, input)).toEqual(first);
    // The removed person cannot reuse the owner's key for anything.
    expect(await removeMember(depsAt(), member, input)).toEqual(notFound);
  });
});

describe("the notebook revision", () => {
  it("rises once for each committed change to notes or members, and for nothing else", async () => {
    const { owner, notebookId } = await newOwner();
    const member = await newActor();
    const revision = async () => (await stateOf(notebookId)).revision;
    expect(await revision()).toBe(0);

    // Creating a note commits one change.
    const createInput = {
      commandId: command(),
      notebookId,
      title: "One",
      body: "",
    };
    const made = await createNote(depsAt(), owner, createInput);
    expect(made.ok).toBe(true);
    expect(await revision()).toBe(1);
    // A replay of it commits nothing.
    await createNote(depsAt(T0 + 9000), owner, createInput);
    expect(await revision()).toBe(1);
    // A refused create (the key is reused for other input) commits nothing.
    await createNote(depsAt(), owner, { ...createInput, title: "Other" });
    expect(await revision()).toBe(1);

    const noteId = made.ok ? made.receipt.noteId : "";
    // Rename: one change. A stale one is a refusal.
    const rename = {
      noteId,
      commandId: command(),
      expectedRevision: 1,
      title: "Two",
    };
    expect((await renameNote(depsAt(), owner, rename)).ok).toBe(true);
    expect(await revision()).toBe(2);
    await renameNote(depsAt(), owner, rename);
    expect(await revision()).toBe(2);
    expect(
      (
        await renameNote(depsAt(), owner, {
          ...rename,
          commandId: command(),
          expectedRevision: 1,
        })
      ).ok,
    ).toBe(false);
    expect(await revision()).toBe(2);

    // Sharing: one change, and it moves the members revision too.
    expect((await share(owner, notebookId, member)).ok).toBe(true);
    expect(await stateOf(notebookId)).toEqual({
      revision: 3,
      membersRevision: 1,
    });
    // A refused share (already a member) changes nothing.
    await share(owner, notebookId, member);
    expect(await stateOf(notebookId)).toEqual({
      revision: 3,
      membersRevision: 1,
    });

    // A member's write moves the watermark but not the members revision.
    await created(member, notebookId, "Theirs");
    expect(await stateOf(notebookId)).toEqual({
      revision: 4,
      membersRevision: 1,
    });
    expect(
      (
        await archiveNote(depsAt(), member, {
          noteId,
          commandId: command(),
          expectedRevision: 2,
        })
      ).ok,
    ).toBe(true);
    expect(await stateOf(notebookId)).toEqual({
      revision: 5,
      membersRevision: 1,
    });

    // Removing the member: one change.
    const { membersRevision } = await membersOf(notebookId);
    expect(
      (
        await removeMember(depsAt(), owner, {
          notebookId,
          commandId: command(),
          expectedRevision: membersRevision,
          userId: member.userId,
        })
      ).ok,
    ).toBe(true);
    expect(await stateOf(notebookId)).toEqual({
      revision: 6,
      membersRevision: 2,
    });

    // The former member's writes are refused and move nothing.
    await createNote(depsAt(), member, {
      commandId: command(),
      notebookId,
      title: "Late",
      body: "",
    });
    expect(await stateOf(notebookId)).toEqual({
      revision: 6,
      membersRevision: 2,
    });
  });

  it("does not move when a note write is refused because another writer won", async () => {
    const { owner, notebookId } = await newOwner();
    const { noteId } = await created(owner, notebookId);
    const before = (await stateOf(notebookId)).revision;
    const outcomes = await Promise.all(
      ["One", "Two"].map((title) =>
        renameNote(depsAt(), owner, {
          noteId,
          commandId: command(),
          expectedRevision: 1,
          title,
        }),
      ),
    );
    expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1);
    expect((await stateOf(notebookId)).revision).toBe(before + 1);
  });

  it("leaves no receipt and no change when another membership change wins between our check and our batch", async () => {
    // The trap: after the other writer's commit the notebook's members
    // revision no longer matches, so the guarded update matches nothing. A
    // receipt guarded only by the notebook existing would still look like
    // success; this one is guarded by this attempt's event id.
    const { owner, notebookId } = await newOwner();
    const [winner, loser] = [await newActor(), await newActor()];
    const { membersRevision } = await membersOf(notebookId);
    const d1 = database.db.$client;
    const racingClient = new Proxy(d1, {
      get(target, property) {
        if (property === "batch") {
          return async (statements: never) => {
            await addMember(depsAt(), owner, {
              notebookId,
              commandId: command(),
              expectedRevision: membersRevision,
              email: emailOf(winner),
            });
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
    const outcome = await addMember(depsAt(T0, racing), owner, {
      notebookId,
      commandId,
      expectedRevision: membersRevision,
      email: emailOf(loser),
    });
    expect(outcome).toEqual({
      ok: false,
      refusal: { code: "revision_conflict" },
    });
    expect(await receiptRows(commandId)).toEqual([]);
    expect(await stateOf(notebookId)).toEqual({
      revision: 1,
      membersRevision: membersRevision + 1,
    });
    const people = (await membersOf(notebookId)).members.map((m) => m.userId);
    expect(people).toContain(winner.userId);
    expect(people).not.toContain(loser.userId);
  });
});

describe("sharing over HTTP, end to end", () => {
  const key = (): string => crypto.randomUUID();
  const browser = (): TestBrowser => new TestBrowser(createApp(), database.env);

  async function person(
    name: string,
  ): Promise<{ http: TestBrowser; email: string; id: string }> {
    const http = browser();
    const email = `${name.toLowerCase()}-${++counter}@example.test`;
    const reply = await http.signUp(name, email);
    expect(reply.status).toBe(201);
    return {
      http,
      email,
      id: (reply.body as { user: { id: string } }).user.id,
    };
  }

  const first = async (http: TestBrowser): Promise<string> => {
    const reply = await http.get("/api/notebooks");
    expect(reply.status).toBe(200);
    return (reply.body as { items: { id: string }[] }).items[0]?.id ?? "";
  };

  it("shares, lets the member read and write, then withdraws access on the next request", async () => {
    const owner = await person("Olive");
    const member = await person("Mel");
    const stranger = await person("Sam");
    const notebookId = await first(owner.http);

    const made = await owner.http.post(`/api/notebooks/${notebookId}/notes`, {
      json: { title: "Shared plan", body: "Eggs." },
      key: key(),
    });
    expect(made.status).toBe(201);
    const noteId = (made.body as { noteId: string }).noteId;

    // Before sharing, the member sees nothing of it, and cannot tell it exists.
    const before = await member.http.get(`/api/notebooks/${notebookId}/notes`);
    expect(before.status).toBe(404);
    expect(before.code).toBe("not_found");
    expect((await member.http.get(`/api/notes/${noteId}`)).status).toBe(404);

    const listing = await owner.http.get(
      `/api/notebooks/${notebookId}/members`,
    );
    const { membersRevision } = listing.body as { membersRevision: number };
    const addKey = key();
    const shared = await owner.http.post(
      `/api/notebooks/${notebookId}/members`,
      {
        json: { email: member.email, expectedRevision: membersRevision },
        key: addKey,
      },
    );
    expect(shared.status).toBe(200);
    const again = await owner.http.post(
      `/api/notebooks/${notebookId}/members`,
      {
        json: { email: member.email, expectedRevision: membersRevision },
        key: addKey,
      },
    );
    expect(again.body).toEqual(shared.body);

    const memberBooks = await member.http.get("/api/notebooks");
    expect(
      (memberBooks.body as { items: { id: string; role: string }[] }).items.map(
        (item) => [item.id === notebookId, item.role],
      ),
    ).toEqual([
      [false, "owner"],
      [true, "member"],
    ]);

    const page = await member.http.get(`/api/notebooks/${notebookId}/notes`);
    expect(page.status).toBe(200);
    expect(
      (page.body as { items: { id: string }[] }).items.map((item) => item.id),
    ).toEqual([noteId]);
    const theirs = await member.http.post(
      `/api/notebooks/${notebookId}/notes`,
      {
        json: { title: "From Mel", body: "" },
        key: key(),
      },
    );
    expect(theirs.status).toBe(201);

    // The owner sees it, and the list never shows an email address.
    const ownersPage = await owner.http.get(
      `/api/notebooks/${notebookId}/notes`,
    );
    expect((ownersPage.body as { items: unknown[] }).items).toHaveLength(2);
    const people = await member.http.get(
      `/api/notebooks/${notebookId}/members`,
    );
    expect(people.status).toBe(200);
    expect(JSON.stringify(people.body)).not.toContain("@");

    // A member cannot manage membership.
    const forbidden = await member.http.post(
      `/api/notebooks/${notebookId}/members`,
      {
        json: { email: stranger.email, expectedRevision: 1 },
        key: key(),
      },
    );
    expect(forbidden.status).toBe(403);
    expect(forbidden.code).toBe("forbidden");
    const noRemove = await member.http.post(
      `/api/notebooks/${notebookId}/members/${owner.id}/remove`,
      { json: { expectedRevision: 1 }, key: key() },
    );
    expect(noRemove.status).toBe(403);

    // The owner cannot be removed, even by themselves.
    const current = (
      (await owner.http.get(`/api/notebooks/${notebookId}/members`)).body as {
        membersRevision: number;
      }
    ).membersRevision;
    const keepOwner = await owner.http.post(
      `/api/notebooks/${notebookId}/members/${owner.id}/remove`,
      { json: { expectedRevision: current }, key: key() },
    );
    expect(keepOwner.status).toBe(409);
    expect(keepOwner.code).toBe("cannot_remove_owner");

    // An unknown address and a stranger's request are refused without leaking.
    const ghost = await owner.http.post(
      `/api/notebooks/${notebookId}/members`,
      {
        json: { email: "nobody@example.test", expectedRevision: current },
        key: key(),
      },
    );
    expect(ghost.status).toBe(404);
    expect(ghost.code).toBe("not_a_user");
    const intruder = await stranger.http.get(
      `/api/notebooks/${notebookId}/members`,
    );
    expect(intruder.status).toBe(404);
    expect(intruder.code).toBe("not_found");

    // Remove the member. Their very next requests are concealed 404s.
    const removed = await owner.http.post(
      `/api/notebooks/${notebookId}/members/${member.id}/remove`,
      { json: { expectedRevision: current }, key: key() },
    );
    expect(removed.status).toBe(200);
    for (const path of [
      `/api/notebooks/${notebookId}/notes`,
      `/api/notebooks/${notebookId}/members`,
      `/api/notes/${noteId}`,
    ]) {
      const reply = await member.http.get(path);
      expect([reply.status, reply.code]).toEqual([404, "not_found"]);
    }
    const afterwards = await member.http.post(
      `/api/notebooks/${notebookId}/notes`,
      {
        json: { title: "Too late", body: "" },
        key: key(),
      },
    );
    expect([afterwards.status, afterwards.code]).toEqual([404, "not_found"]);
    const gone = await member.http.get("/api/notebooks");
    expect(
      (gone.body as { items: { id: string }[] }).items.map((item) => item.id),
    ).not.toContain(notebookId);

    // The owner still has everything.
    const ownerAfter = await owner.http.get(
      `/api/notebooks/${notebookId}/notes`,
    );
    expect((ownerAfter.body as { items: unknown[] }).items).toHaveLength(2);
    // The notebook counted each committed change once: two notes, one share, one removal. The replayed share added nothing.
    const [row] = await database.db
      .select({ revision: notebooks.revision })
      .from(notebooks)
      .where(eq(notebooks.id, notebookId));
    expect(row?.revision).toBe(4);
  });

  it("keeps the old personal routes working", async () => {
    const owner = await person("Pia");
    const made = await owner.http.post("/api/notes", {
      json: { title: "Personal", body: "" },
      key: key(),
    });
    expect(made.status).toBe(201);
    const notebookId = await first(owner.http);
    const viaNotebook = await owner.http.get(
      `/api/notebooks/${notebookId}/notes`,
    );
    const viaPersonal = await owner.http.get("/api/notes");
    expect(viaPersonal.body).toEqual(viaNotebook.body);
    expect((viaPersonal.body as { items: unknown[] }).items).toHaveLength(1);
  });
});
