import { publicNoteEvent } from "@keel-notes/contracts/notes";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  dispatch,
  enqueue,
  eventually,
  type LiveProbe,
  Person,
  queryD1,
  startTestWorker,
  type TestWorker,
} from "./testing/worker.ts";

/**
 * Public note events from commit to client, in workerd: the real Worker, D1,
 * Durable Object, a real local Cloudflare Queue with the Worker's own
 * consumer, and real WebSockets. Three Workers run, because three tests need
 * a failure switch set that the others must not have:
 *
 * - `normal`: nothing switched on.
 * - `queueOnly`: the after-commit notification to the notebook's object and
 *   the after-commit dispatch are both off, so only the outbox sweep and the
 *   queue consumer can deliver anything.
 * - `crashing`: the dispatcher stops after its first send of a row, before it
 *   marks the row sent, and its lease is short.
 */
let normal: TestWorker;
let queueOnly: TestWorker;
let crashing: TestWorker;

beforeAll(async () => {
  [normal, queueOnly, crashing] = await Promise.all([
    startTestWorker(),
    startTestWorker({
      vars: {
        FAULT_SKIP_LIVE_NOTIFY: "1",
        FAULT_SKIP_AFTER_COMMIT_DISPATCH: "1",
      },
    }),
    startTestWorker({
      vars: { FAULT_CRASH_AFTER_SEND: "1", EVENTS_LEASE_MS: "500" },
    }),
  ]);
}, 180_000);
afterAll(async () => {
  await Promise.all([normal, queueOnly, crashing].map((w) => w?.dispose()));
});

let counter = 0;
async function person(worker: TestWorker, name: string): Promise<Person> {
  const who = new Person(worker, `${name}${++counter}`);
  await who.signUp();
  return who;
}

/** An owner whose personal notebook is shared with each name, with the notebook created first. */
async function sharedNotebook(worker: TestWorker, ...names: string[]) {
  const owner = await person(worker, "Olive");
  const seed = await owner.makeNote("Seed");
  const members: Person[] = [];
  for (const name of names) {
    const member = await person(worker, name);
    await owner.share(owner.notebookId, member);
    members.push(member);
  }
  return { owner, members, notebookId: owner.notebookId, seed };
}

async function open(who: Person, notebookId: string): Promise<LiveProbe> {
  const probe = who.openLive(notebookId);
  await probe.ask();
  await probe.until(() => probe.last !== undefined, "the first snapshot");
  return probe;
}

interface Row {
  event_id: string;
  type: string;
  status: string;
  attempts: number;
  claimed_until: number | null;
  payload: string;
  revision: number;
}
const outbox = (worker: TestWorker, notebookId: string): Row[] =>
  queryD1<Row>(
    worker.stateDir,
    "SELECT * FROM event_outbox WHERE notebook_id = ? ORDER BY revision",
    notebookId,
  );
const quarantined = (
  worker: TestWorker,
): { reason: string; event_id: string | null }[] =>
  queryD1(worker.stateDir, "SELECT reason, event_id FROM event_quarantine");
const repeats = (worker: TestWorker, eventId: string): number | undefined =>
  queryD1<{ repeats: number }>(
    worker.stateDir,
    "SELECT repeats FROM processed_event WHERE consumer = 'activity' AND event_id = ?",
    eventId,
  )[0]?.repeats;

describe("a committed change reaches the feed and the open page", () => {
  it("gives a member's open socket the same event the outbox holds, and the activity line", async () => {
    const { owner, members, notebookId, seed } = await sharedNotebook(
      normal,
      "Mel",
    );
    const mel = members[0] as Person;
    const live = await open(mel, notebookId);

    const renamed = await owner.renameNote(
      seed.noteId,
      seed.revision,
      "Renamed",
    );
    const frame = await eventually("the event on Mel's socket", () =>
      live.frames.find((each) => each.eventId === renamed.eventId),
    );

    // The event Mel received is the event stored in the outbox, field for field, and valid.
    const row = outbox(normal, notebookId).find(
      (each) => each.event_id === renamed.eventId,
    );
    expect(row).toBeDefined();
    expect(frame.event).toEqual(JSON.parse(row?.payload ?? "null"));
    const event = publicNoteEvent.parse(frame.event);
    expect(event).toMatchObject({
      id: renamed.eventId,
      source: "urn:keel:notes",
      type: "dev.keel.notes.renamed.v1",
      subject: seed.noteId,
      data: { notebookId, title: "Renamed" },
    });
    expect(frame.titles).toContain("Renamed");

    // The activity consumer recorded one line, readable by both members.
    for (const reader of [owner, mel]) {
      const lines = await waitForActivity(reader, notebookId, renamed.eventId);
      expect(lines.filter((each) => each.eventId === renamed.eventId)).toEqual([
        expect.objectContaining({
          kind: "renamed",
          title: "Renamed",
          actor: expect.objectContaining({ name: owner.name }),
        }),
      ]);
    }
    // The outbox row ends up sent.
    await eventually("the row marked sent", () =>
      outbox(normal, notebookId).find(
        (each) => each.event_id === renamed.eventId,
      )?.status === "sent"
        ? true
        : undefined,
    );
    live.close();
  });

  it("quarantines a malformed delivery without blocking the next one", async () => {
    const { owner, notebookId, seed } = await sharedNotebook(normal);
    await enqueue(normal, {
      specversion: "1.0",
      id: "not-a-uuid",
      type: "dev.keel.notes.renamed.v1",
    });
    await enqueue(normal, "just text");
    await eventually("both quarantined", () => {
      const rows = quarantined(normal).filter((row) =>
        row.reason.startsWith("malformed"),
      );
      return rows.length >= 2 ? rows : undefined;
    });

    const renamed = await owner.renameNote(
      seed.noteId,
      seed.revision,
      "After the bad ones",
    );
    const reply = await waitForActivity(owner, notebookId, renamed.eventId);
    expect(reply.some((line) => line.kind === "renamed")).toBe(true);
  });

  it("adds no second activity line when the same event is delivered again", async () => {
    const { owner, notebookId, seed } = await sharedNotebook(normal);
    const renamed = await owner.renameNote(seed.noteId, seed.revision, "Once");
    await waitForActivity(owner, notebookId, renamed.eventId);
    const row = outbox(normal, notebookId).find(
      (each) => each.event_id === renamed.eventId,
    );

    await enqueue(normal, JSON.parse(row?.payload ?? "null"));
    await enqueue(normal, JSON.parse(row?.payload ?? "null"));
    await eventually("the repeats counted", () =>
      (repeats(normal, renamed.eventId) ?? 0) >= 2 ? true : undefined,
    );
    const lines = (await owner.activity(notebookId)).items.filter(
      (line) => line.eventId === renamed.eventId,
    );
    expect(lines).toHaveLength(1);
  });
});

async function waitForActivity(
  who: Person,
  notebookId: string,
  eventId: string,
) {
  for (const _ of Array.from({ length: 150 })) {
    const reply = await who.activity(notebookId);
    if (reply.items.some((line) => line.eventId === eventId)) {
      return reply.items;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error("Timed out waiting for the activity line");
}

describe("a person who is no longer a member", () => {
  it("is sent nothing after the removal, though the queue delivers the event to the notebook", async () => {
    const { owner, members, notebookId, seed } = await sharedNotebook(
      normal,
      "Mel",
      "Xena",
    );
    const [mel, xena] = members as [Person, Person];
    const melLive = await open(mel, notebookId);
    const xenaLive = await open(xena, notebookId);

    const removed = await owner.remove(notebookId, xena);
    expect(removed.status).toBe(200);
    await xenaLive.until(
      () => xenaLive.closed !== undefined,
      "Xena's socket closing",
    );
    expect(xenaLive.closed?.code).toBe(4003);
    const framesAtRemoval = xenaLive.frames.length;

    const renamed = await owner.renameNote(
      seed.noteId,
      seed.revision,
      "After Xena",
    );
    await melLive.until(
      () => melLive.frames.some((frame) => frame.eventId === renamed.eventId),
      "Mel receiving the event",
    );
    // Deliver the same event to the notebook again, as a redelivery would.
    const row = outbox(normal, notebookId).find(
      (each) => each.event_id === renamed.eventId,
    );
    await enqueue(normal, JSON.parse(row?.payload ?? "null"));
    await eventually("the repeat counted", () =>
      (repeats(normal, renamed.eventId) ?? 0) >= 1 ? true : undefined,
    );

    expect(xenaLive.frames).toHaveLength(framesAtRemoval);
    expect(
      xenaLive.frames.some((frame) => frame.eventId === renamed.eventId),
    ).toBe(false);
    // A reconnect is refused, and the activity is hers no longer.
    const again = await open(xena, notebookId).catch(() => undefined);
    expect(again?.last?.eventId ?? null).toBeNull();
    expect((await xena.activity(notebookId)).status).toBe(404);
    melLive.close();
  });
});

describe("with only the queue to deliver anything", () => {
  it("leaves a commit's outbox row for the sweep, then delivers it through the queue to the open page and the feed", async () => {
    const { owner, members, notebookId, seed } = await sharedNotebook(
      queueOnly,
      "Mel",
    );
    const mel = members[0] as Person;
    const live = await open(mel, notebookId);

    const renamed = await owner.renameNote(
      seed.noteId,
      seed.revision,
      "Via the queue",
    );
    // Nothing told the object and nothing dispatched: the row waits, and Mel's page has not moved.
    const stranded = outbox(queueOnly, notebookId).find(
      (each) => each.event_id === renamed.eventId,
    );
    expect(stranded).toMatchObject({ status: "pending", attempts: 0 });
    await new Promise((done) => setTimeout(done, 1500));
    expect(live.frames.some((frame) => frame.eventId === renamed.eventId)).toBe(
      false,
    );
    expect(live.last?.titles).not.toContain("Via the queue");

    // The cron sweep sends it. The consumer applies the activity, then tells the object.
    const swept = await dispatch(queueOnly);
    expect(swept.status).toBe(200);
    const frame = await eventually("the event on Mel's socket", () =>
      live.frames.find((each) => each.eventId === renamed.eventId),
    );
    expect(frame.titles).toContain("Via the queue");
    expect(
      (await waitForActivity(mel, notebookId, renamed.eventId)).find(
        (line) => line.eventId === renamed.eventId,
      )?.kind,
    ).toBe("renamed");
    expect(
      outbox(queueOnly, notebookId).find(
        (each) => each.event_id === renamed.eventId,
      )?.status,
    ).toBe("sent");
    live.close();
  });

  it("resynchronises the feed when a later event arrives first, and never moves the page back to an earlier one", async () => {
    const { owner, members, notebookId, seed } = await sharedNotebook(
      queueOnly,
      "Mel",
    );
    const mel = members[0] as Person;
    const live = await open(mel, notebookId);
    const second = await owner.renameNote(seed.noteId, seed.revision, "Second");
    const third = await owner.renameNote(seed.noteId, second.revision, "Third");
    const rows = outbox(queueOnly, notebookId).filter(
      (row) => row.status === "pending",
    );
    // The seed's created event, then the two renames.
    expect(rows.map((row) => row.type)).toEqual([
      "dev.keel.notes.created.v1",
      "dev.keel.notes.renamed.v1",
      "dev.keel.notes.renamed.v1",
    ]);
    const [first, , last] = rows as [Row, Row, Row];

    // Only the newest arrives. The feed catches up from the outbox, in order.
    await enqueue(queueOnly, JSON.parse(last.payload));
    const feed = await waitForActivity(owner, notebookId, third.eventId);
    expect(feed.map((line) => line.title)).toEqual(["Third", "Second", "Seed"]);
    expect(feed.map((line) => line.kind)).toEqual([
      "renamed",
      "renamed",
      "created",
    ]);

    // The older ones arrive late: nothing is added, and the page keeps the newest event.
    await enqueue(queueOnly, JSON.parse(first.payload));
    await enqueue(queueOnly, JSON.parse(rows[1]?.payload ?? "null"));
    await eventually("repeats counted", () =>
      (repeats(queueOnly, first.event_id) ?? 0) >= 0 &&
      repeats(queueOnly, second.eventId) !== undefined
        ? true
        : undefined,
    );
    expect((await owner.activity(notebookId)).items).toHaveLength(3);
    await new Promise((done) => setTimeout(done, 800));
    expect(live.last?.eventId).toBe(third.eventId);
    expect(
      live.frames
        .map((frame) => frame.eventId)
        .filter((id) => id === first.event_id),
    ).toEqual([]);
    live.close();
  });
});

describe("a dispatcher that stops after sending", () => {
  it("is followed by a second delivery of the same event, and still one activity line", async () => {
    const { owner, members, notebookId, seed } = await sharedNotebook(
      crashing,
      "Mel",
    );
    const mel = members[0] as Person;
    const live = await open(mel, notebookId);
    const renamed = await owner.renameNote(
      seed.noteId,
      seed.revision,
      "Sent once, marked never",
    );

    // The first send reached the queue, so the consumer applies it...
    const feed = await waitForActivity(owner, notebookId, renamed.eventId);
    expect(
      feed.filter((line) => line.eventId === renamed.eventId),
    ).toHaveLength(1);
    // ...but the dispatcher stopped before marking it: pending, claimed, attempted once.
    const stuck = outbox(crashing, notebookId).find(
      (each) => each.event_id === renamed.eventId,
    );
    expect(stuck).toMatchObject({ status: "pending", attempts: 1 });
    expect(stuck?.claimed_until).not.toBeNull();

    // After the lease, the sweep sends it again.
    await new Promise((done) => setTimeout(done, 700));
    const swept = await dispatch(crashing);
    expect(swept.status).toBe(200);
    await eventually("the row marked sent", () =>
      outbox(crashing, notebookId).find(
        (each) => each.event_id === renamed.eventId,
      )?.status === "sent"
        ? true
        : undefined,
    );
    expect(
      outbox(crashing, notebookId).find(
        (each) => each.event_id === renamed.eventId,
      )?.attempts,
    ).toBe(2);
    // The consumer saw the event a second time, and did nothing to the feed.
    await eventually("the redelivery counted", () =>
      repeats(crashing, renamed.eventId) === 1 ? true : undefined,
    );
    const after = (await owner.activity(notebookId)).items.filter(
      (line) => line.eventId === renamed.eventId,
    );
    expect(after).toHaveLength(1);
    // And Mel's page got the event identity once it was applied.
    await live.until(
      () => live.frames.some((frame) => frame.eventId === renamed.eventId),
      "the event on Mel's socket",
    );
    live.close();
  });
});
