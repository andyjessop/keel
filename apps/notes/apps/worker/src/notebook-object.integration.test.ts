import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  type LiveProbe,
  Person,
  sqliteFiles,
  startTestWorker,
  type TestWorker,
} from "./testing/worker.ts";

/**
 * The notebook object, running in workerd with the real Worker, real D1 and
 * real WebSockets. Each test builds its own notebook with its own people, so
 * they share one Worker and never see each other.
 *
 * What the pure coordinator tests cannot show is shown here: that the Worker
 * authenticates and forwards the upgrade, that the object registers the
 * socket before it reads, that D1 and the object's own SQLite are really
 * used, and that a stopped and restarted Worker keeps a revocation.
 */
let worker: TestWorker;

beforeAll(async () => {
  worker = await startTestWorker();
}, 120_000);
afterAll(() => worker?.dispose());

let counter = 0;
async function person(name: string): Promise<Person> {
  const who = new Person(worker, `${name}${++counter}`);
  await who.signUp();
  return who;
}

/** An owner who has shared their personal notebook with each of `members`. */
async function sharedNotebook(...names: string[]) {
  const owner = await person("Olive");
  await owner.notebooks();
  const members: Person[] = [];
  for (const name of names) {
    const member = await person(name);
    await owner.share(owner.notebookId, member);
    members.push(member);
  }
  return { owner, members, notebookId: owner.notebookId };
}

async function open(who: Person, notebookId: string): Promise<LiveProbe> {
  const probe = who.openLive(notebookId);
  await probe.ask();
  return probe;
}

async function notebookRevision(who: Person, id: string): Promise<number> {
  const found = (await who.notebooks()).find((item) => item.id === id);
  if (found === undefined) {
    throw new Error("notebook not listed");
  }
  return found.revision;
}

describe("a member's live connection", () => {
  it("opens with the notebook as it is now, and sees each later change at its revision", async () => {
    const { owner, members, notebookId } = await sharedNotebook("Mel");
    const mel = members[0] as Person;
    await owner.createNote("Shopping");

    const live = await open(mel, notebookId);
    await live.until(() => live.last !== undefined, "the first snapshot");
    expect(live.last?.titles).toEqual(["Shopping"]);
    expect(live.last?.revision).toBe(await notebookRevision(owner, notebookId));

    await owner.createNote("Errands");
    await live.until(
      () => live.last?.titles.includes("Errands") === true,
      "the new note",
    );
    expect(live.last?.revision).toBe(await notebookRevision(owner, notebookId));
    live.close();
  });

  it("refuses the wrong origin, no session, a stranger, binary frames and oversized frames", async () => {
    const { owner, notebookId } = await sharedNotebook();
    const stranger = await person("Sam");

    const foreign = owner.openLive(notebookId, { origin: "https://evil.test" });
    await foreign.until(() => foreign.closed !== undefined, "a refusal");
    expect(foreign.frames).toEqual([]);

    const nobody = new Person(worker, "nobody").openLive(notebookId);
    await nobody.until(() => nobody.closed !== undefined, "a close");
    expect(nobody.closed?.code).toBe(4001);

    const outsider = stranger.openLive(notebookId);
    await outsider.ask();
    await outsider.until(() => outsider.closed !== undefined, "a close");
    expect(outsider.closed?.code).toBe(4003);
    expect(outsider.frames).toEqual([]);

    const binary = await open(owner, notebookId);
    await binary.until(() => binary.last !== undefined, "a snapshot");
    binary.sendRaw(new Uint8Array([1, 2, 3]));
    await binary.until(() => binary.closed !== undefined, "a close");
    expect(binary.closed?.code).toBe(1003);

    const big = await open(owner, notebookId);
    await big.until(() => big.last !== undefined, "a snapshot");
    big.sendRaw("x".repeat(4096));
    await big.until(() => big.closed !== undefined, "a close");
    expect(big.closed?.code).toBe(1009);
  });
});

describe("removing a member with sockets open", () => {
  it("closes the removed member with 4003, keeps delivering to the survivor and refuses the reconnect", async () => {
    const { owner, members, notebookId } = await sharedNotebook("Mel", "Xena");
    const [mel, xena] = members as [Person, Person];
    await owner.createNote("Before");
    const melLive = await open(mel, notebookId);
    const xenaLive = await open(xena, notebookId);
    await melLive.until(() => melLive.last !== undefined, "Mel's snapshot");
    await xenaLive.until(() => xenaLive.last !== undefined, "Xena's snapshot");
    expect(xenaLive.last?.revision).toBe(melLive.last?.revision);

    const removal = await owner.remove(notebookId, xena);
    expect(removal.status).toBe(200);
    const removedAt = ((await removal.json()) as { revision: number }).revision;

    await xenaLive.until(() => xenaLive.closed !== undefined, "Xena's close");
    expect(xenaLive.closed?.code).toBe(4003);
    // Nothing at or after the removal reached her.
    expect(
      Math.max(...xenaLive.frames.map((frame) => frame.revision)),
    ).toBeLessThan(removedAt);

    await melLive.until(
      () => (melLive.last?.revision ?? 0) >= removedAt,
      "the removal's revision",
    );
    await owner.createNote("After");
    await melLive.until(
      () => melLive.last?.titles.includes("After") === true,
      "the later edit",
    );
    expect(melLive.last?.revision).toBe(
      await notebookRevision(owner, notebookId),
    );
    expect(
      xenaLive.frames.every((frame) => !frame.titles.includes("After")),
    ).toBe(true);

    // Her reconnect is refused, and so is a plain read.
    const retry = await open(xena, notebookId);
    await retry.until(
      () => retry.closed !== undefined,
      "the refused reconnect",
    );
    expect(retry.closed?.code).toBe(4003);
    expect(retry.frames).toEqual([]);
    expect(
      (await xena.send("GET", `/api/notebooks/${notebookId}/notes`)).status,
    ).toBe(404);
    melLive.close();
  });

  it("orders a burst of edits and a removal: the removed member sees only revisions before it, the survivor ends on the last", async () => {
    const { owner, members, notebookId } = await sharedNotebook("Mel", "Xena");
    const [mel, xena] = members as [Person, Person];
    const melLive = await open(mel, notebookId);
    const xenaLive = await open(xena, notebookId);
    await melLive.until(() => melLive.last !== undefined, "Mel's snapshot");
    await xenaLive.until(() => xenaLive.last !== undefined, "Xena's snapshot");

    const edits = Array.from({ length: 12 }, (_, index) =>
      owner.createNote(`Burst ${index}`),
    );
    const removal = owner.remove(notebookId, xena);
    const [reply] = await Promise.all([removal, ...edits]);
    expect(reply.status).toBe(200);
    const removedAt = ((await reply.json()) as { revision: number }).revision;
    await owner.createNote("Last");

    const finalRevision = await notebookRevision(owner, notebookId);
    await melLive.until(
      () => melLive.last?.revision === finalRevision,
      "the survivor's last revision",
    );
    expect(melLive.last?.titles).toContain("Last");
    await xenaLive.until(() => xenaLive.closed !== undefined, "Xena's close");
    expect(xenaLive.closed?.code).toBe(4003);
    for (const frame of xenaLive.frames) {
      expect(frame.revision).toBeLessThan(removedAt);
    }
    melLive.close();
  });
});

describe("a restarted Worker", () => {
  it("keeps a member out, and the object's own SQLite still holds the revocation", async () => {
    const { owner, members, notebookId } = await sharedNotebook("Mel", "Xena");
    const [mel, xena] = members as [Person, Person];
    const xenaLive = await open(xena, notebookId);
    await xenaLive.until(() => xenaLive.last !== undefined, "Xena's snapshot");
    const reply = await owner.remove(notebookId, xena);
    expect(reply.status).toBe(200);
    await xenaLive.until(() => xenaLive.closed !== undefined, "Xena's close");
    const membersRevision = (
      (await reply.json()) as { membersRevision: number }
    ).membersRevision;

    await worker.stop();
    const revoked = readRevocations();
    expect(revoked.get(xena.userId)).toBe(membersRevision);
    expect(inProgress()).toEqual([]);

    worker = await startTestWorker({ stateDir: worker.stateDir });
    // The same sessions work on the new port; only the origin changed.
    for (const who of [owner, mel, xena]) {
      Object.assign(who, { worker });
    }
    const retry = await open(xena, notebookId);
    await retry.until(
      () => retry.closed !== undefined,
      "the refused reconnect",
    );
    expect(retry.closed?.code).toBe(4003);
    expect(retry.frames).toEqual([]);

    const melLive = await open(mel, notebookId);
    await melLive.until(() => melLive.last !== undefined, "Mel's snapshot");
    await owner.createNote("After restart");
    await melLive.until(
      () => melLive.last?.titles.includes("After restart") === true,
      "an edit after the restart",
    );
    melLive.close();
  }, 120_000);
});

describe("a revocation cut short by the object stopping", () => {
  it("is finished when D1 shows the removal committed, and rolled back when it shows nothing happened", async () => {
    const committed = await sharedNotebook("Mel", "Xena");
    const [mel, xena] = committed.members as [Person, Person];
    const never = await sharedNotebook("Nora");
    const [nora] = never.members as [Person];
    // The objects exist (and have their tables) once someone has connected.
    for (const [who, id] of [
      [mel, committed.notebookId],
      [nora, never.notebookId],
    ] as const) {
      const live = await open(who, id);
      await live.until(() => live.last !== undefined, "a snapshot");
      live.close();
    }

    await worker.stop();
    // Simulate two crashes. In the first the removal reached D1 but the object
    // never closed anything or cleared its mark. In the second the object
    // marked the revocation and died before D1 changed.
    markInProgress(committed.notebookId, xena.userId);
    markInProgress(never.notebookId, nora.userId);
    removeFromD1(committed.notebookId, xena.userId);

    worker = await startTestWorker({ stateDir: worker.stateDir });
    for (const who of [committed.owner, mel, xena, never.owner, nora]) {
      Object.assign(who, { worker });
    }
    // A survivor connecting wakes the object, which recovers before it delivers.
    const melLive = await open(mel, committed.notebookId);
    await melLive.until(() => melLive.last !== undefined, "Mel's snapshot");
    const noraLive = await open(nora, never.notebookId);
    await noraLive.until(() => noraLive.last !== undefined, "Nora's snapshot");
    expect(noraLive.closed).toBeUndefined();
    melLive.close();
    noraLive.close();

    await worker.stop();
    expect(inProgress()).toEqual([]);
    expect(readRevocations().has(xena.userId)).toBe(true);
    expect(readRevocations().has(nora.userId)).toBe(false);
    worker = await startTestWorker({ stateDir: worker.stateDir });
    for (const who of [committed.owner, mel, xena, never.owner, nora]) {
      Object.assign(who, { worker });
    }
  }, 120_000);
});

/** Opens each object's SQLite file and runs `use` on the one for `notebookId`. */
function withObject(notebookId: string, use: (db: DatabaseSync) => void): void {
  for (const file of sqliteFiles(worker.stateDir, "do")) {
    const database = new DatabaseSync(file);
    try {
      const named = database
        .prepare("SELECT value FROM _cf_KV WHERE key = 'notebookId'")
        .all() as { value: Uint8Array }[];
      const stored = named[0]?.value;
      // Durable Object KV values are serialised; the id is in there as text.
      if (stored !== undefined && Buffer.from(stored).includes(notebookId)) {
        use(database);
      }
    } finally {
      database.close();
    }
  }
}

function markInProgress(notebookId: string, userId: string): void {
  withObject(notebookId, (database) => {
    database
      .prepare(
        "INSERT INTO revocation_in_progress (user_id, started_at) VALUES (?, ?)",
      )
      .run(userId, Date.now());
  });
}

function removeFromD1(notebookId: string, userId: string): void {
  for (const file of sqliteFiles(worker.stateDir, "d1")) {
    const database = new DatabaseSync(file);
    try {
      database
        .prepare(
          "DELETE FROM notebook_member WHERE notebook_id = ? AND user_id = ?",
        )
        .run(notebookId, userId);
    } finally {
      database.close();
    }
  }
}

/** What the objects have saved as revocations, read from their SQLite files while the Worker is stopped. */
function readRevocations(): Map<string, number> {
  const found = new Map<string, number>();
  for (const file of sqliteFiles(worker.stateDir, "do")) {
    const database = new DatabaseSync(file, { readOnly: true });
    try {
      const tables = database
        .prepare("SELECT name FROM sqlite_master WHERE name = 'revocation'")
        .all();
      if (tables.length > 0) {
        for (const row of database
          .prepare("SELECT user_id, members_revision FROM revocation")
          .all() as { user_id: string; members_revision: number }[]) {
          found.set(row.user_id, row.members_revision);
        }
      }
    } finally {
      database.close();
    }
  }
  return found;
}

function inProgress(): string[] {
  const users: string[] = [];
  for (const file of sqliteFiles(worker.stateDir, "do")) {
    const database = new DatabaseSync(file, { readOnly: true });
    try {
      const tables = database
        .prepare(
          "SELECT name FROM sqlite_master WHERE name = 'revocation_in_progress'",
        )
        .all();
      if (tables.length > 0) {
        for (const row of database
          .prepare("SELECT user_id FROM revocation_in_progress")
          .all() as { user_id: string }[]) {
          users.push(row.user_id);
        }
      }
    } finally {
      database.close();
    }
  }
  return users;
}
