import type { PublicNoteEvent } from "@keel-notes/contracts/notes";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createApp } from "./app.ts";
import type { Bindings } from "./env.ts";
import { applyEvent } from "./modules/activity/public.ts";
import {
  type Delivery,
  type EventConsumer,
  handleEventBatch,
  MAX_DELIVERIES,
} from "./modules/events/public.ts";
import { eventConsumers, queue } from "./queue.ts";
import { TestBrowser } from "./testing/browser.ts";
import { createTestDatabase, type TestDatabase } from "./testing/database.ts";
import {
  createWorld,
  eventOf,
  key,
  type OutboxRow,
  type World,
} from "./testing/people.ts";

/**
 * The producer side of public note events against a real D1 (workerd, through
 * Wrangler's platform proxy): which commits leave an outbox row and which
 * don't, how the dispatcher claims, sends, retries and gives up, and what the
 * queue consumer does with a duplicate, a gap, a malformed body and a
 * failure. The queue itself is a recording double here; the real queue, with
 * the real consumer, is in `note-events.integration.test.ts`.
 */
let database: TestDatabase;
let world: World;

beforeAll(async () => {
  database = await createTestDatabase();
  world = createWorld(database);
});
afterAll(() => database.dispose());

type Person = import("./testing/people.ts").Person;
const person = (name: string) => world.person(name);
const create = (...args: Parameters<typeof world.create>) =>
  world.create(...args);
const rename = (...args: Parameters<typeof world.rename>) =>
  world.rename(...args);
const archive = (...args: Parameters<typeof world.archive>) =>
  world.archive(...args);
const share = (...args: Parameters<typeof world.share>) => world.share(...args);
const outbox = (notebookId: string) => world.outbox(notebookId);
const count = (sql: string, ...params: (string | number)[]) =>
  world.count(sql, ...params);

describe("the outbox row of a commit", () => {
  it("is written with the change: one per create, rename and archive, with the receipt's event id", async () => {
    const olive = await person("Olive");
    const made = await create(olive, "Apples");
    const renamed = await rename(olive, made.noteId, made.revision, "Pears");
    const archived = await archive(olive, made.noteId, renamed.revision);

    const rows = await outbox(olive.notebookId);
    expect(rows.map((row) => row.type)).toEqual([
      "dev.keel.notes.created.v1",
      "dev.keel.notes.renamed.v1",
      "dev.keel.notes.archived.v1",
    ]);
    // The CloudEvent id is the commit's event id, the same one the caller's receipt carries.
    expect(rows.map((row) => row.event_id)).toEqual([
      made.eventId,
      renamed.eventId,
      archived.eventId,
    ]);
    // Its revision is the notebook's: one per commit.
    expect(rows.map((row) => row.revision)).toEqual([1, 2, 3]);
    expect(rows.map((row) => eventOf(row).data.title)).toEqual([
      "Apples",
      "Pears",
      "Pears",
    ]);
    for (const row of rows) {
      const event = eventOf(row);
      expect(event.subject).toBe(made.noteId);
      expect(event.source).toBe("urn:keel:notes");
      expect(event.data.notebookId).toBe(olive.notebookId);
      expect(event.data.notebookRevision).toBe(row.revision);
      expect(row.status).toBe("pending");
      expect(row.attempts).toBe(0);
      // Who did it is kept on the row, and is not in the public event.
      expect(row.actor_id).toBe(olive.id);
      expect(row.payload).not.toContain("a private body");
      expect(row.payload).not.toContain("@");
    }
  });

  it("keeps who made a change on the row and out of the public event", async () => {
    const olive = await person("Olive");
    const mel = await person("Mel");
    await create(olive, "Apples");
    await share(olive, mel);
    await create(mel, "Shopping", olive.notebookId);
    const row = (await outbox(olive.notebookId)).at(-1);
    expect(row?.actor_id).toBe(mel.id);
    expect(row?.payload).not.toContain(mel.id);
    expect(row?.payload).not.toContain(mel.email);
    expect(row?.payload).not.toContain("Mel");
  });

  it("is written for no refusal, no replay and no failed write", async () => {
    const olive = await person("Olive");
    const sam = await person("Sam");
    const made = await create(olive, "Apples");
    const before = (await outbox(olive.notebookId)).length;
    expect(before).toBe(1);

    const stale = await olive.http.post(`/api/notes/${made.noteId}/rename`, {
      json: { expectedRevision: 99, title: "No" },
      key: key(),
    });
    expect(stale.status).toBe(409);
    const stranger = await sam.http.post(`/api/notes/${made.noteId}/rename`, {
      json: { expectedRevision: made.revision, title: "No" },
      key: key(),
    });
    expect(stranger.status).toBe(404);
    const outsider = await sam.http.post(
      `/api/notebooks/${olive.notebookId}/notes`,
      {
        json: { title: "No", body: "" },
        key: key(),
      },
    );
    expect(outsider.status).toBe(404);

    // The same command again is a replay: same receipt, no new row.
    const command = key();
    const first = await olive.http.post(`/api/notes/${made.noteId}/rename`, {
      json: { expectedRevision: made.revision, title: "Pears" },
      key: command,
    });
    const again = await olive.http.post(`/api/notes/${made.noteId}/rename`, {
      json: { expectedRevision: made.revision, title: "Pears" },
      key: command,
    });
    expect(again.body).toEqual(first.body);
    // The same key with other input is refused.
    const reused = await olive.http.post(`/api/notes/${made.noteId}/rename`, {
      json: { expectedRevision: made.revision, title: "Other" },
      key: command,
    });
    expect(reused.status).toBe(409);

    // An archived note can't be changed, and a refusal leaves no event.
    await archive(olive, made.noteId, 2);
    const late = await olive.http.post(`/api/notes/${made.noteId}/rename`, {
      json: { expectedRevision: 3, title: "Late" },
      key: key(),
    });
    expect(late.status).toBe(409);

    // Exactly the rename and the archive, besides the create.
    expect((await outbox(olive.notebookId)).map((row) => row.type)).toEqual([
      "dev.keel.notes.created.v1",
      "dev.keel.notes.renamed.v1",
      "dev.keel.notes.archived.v1",
    ]);
  });

  it("is written once when two requests race on one command id", async () => {
    const olive = await person("Olive");
    const command = key();
    const send = () =>
      olive.http.post(`/api/notebooks/${olive.notebookId}/notes`, {
        json: { title: "Raced", body: "" },
        key: command,
      });
    const [a, b] = await Promise.all([send(), send()]);
    expect([a.status, b.status].sort()).toEqual([201, 201]);
    expect((a.body as { eventId: string }).eventId).toBe(
      (b.body as { eventId: string }).eventId,
    );
    expect(await outbox(olive.notebookId)).toHaveLength(1);
  });

  it("is not written for a membership change, so the next event's revision may skip", async () => {
    const olive = await person("Olive");
    const mel = await person("Mel");
    const made = await create(olive, "Apples");
    await share(olive, mel);
    await rename(olive, made.noteId, made.revision, "Pears");
    expect((await outbox(olive.notebookId)).map((row) => row.revision)).toEqual(
      [1, 3],
    );
  });

  it("is refused by the database when two events claim one notebook revision", async () => {
    const olive = await person("Olive");
    await create(olive, "Apples");
    const [row] = await outbox(olive.notebookId);
    await expect(
      database.env.DB.prepare(
        `INSERT INTO event_outbox (event_id, type, notebook_id, subject, revision, actor_id, payload, occurred_at, next_attempt_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, '{}', 1, 1, 1)`,
      )
        .bind(
          crypto.randomUUID(),
          "x",
          row?.notebook_id ?? "",
          "s",
          row?.revision ?? 0,
          "a",
        )
        .run(),
    ).rejects.toThrow();
    await expect(
      database.env.DB.prepare(
        `INSERT INTO event_outbox (event_id, type, notebook_id, subject, revision, actor_id, payload, occurred_at, status, next_attempt_at, created_at)
         VALUES (?, 'x', 'nb', 's', 99, 'a', '{}', 1, 'weird', 1, 1)`,
      )
        .bind(crypto.randomUUID())
        .run(),
    ).rejects.toThrow();
  });
});

describe("the queue consumer", () => {
  /** A delivery of a body, recording how the queue was told to treat it. */
  function delivery(body: unknown, attempts = 1) {
    const ack = vi.fn();
    const retry = vi.fn();
    const message: Delivery = { body, attempts, ack, retry };
    return { message, ack, retry };
  }
  const run = (
    messages: Delivery[],
    env: Bindings = database.env,
    consumers = eventConsumers,
  ) => handleEventBatch({ messages }, env, consumers);

  async function activityOf(who: Person) {
    const reply = await who.http.get(
      `/api/notebooks/${who.notebookId}/activity`,
    );
    expect(reply.status).toBe(200);
    return (
      reply.body as {
        items: {
          eventId: string;
          kind: string;
          title: string;
          actor: { name: string };
        }[];
      }
    ).items;
  }

  it("records the activity of an event, and hands the event to the notebook's object", async () => {
    const olive = await person("Olive");
    const made = await create(olive, "Apples");
    const [row] = await outbox(olive.notebookId);
    const event = eventOf(row as OutboxRow);
    database.objectCalls.length = 0;

    const { message, ack } = delivery(event);
    const [result] = await run([message]);
    expect(result).toEqual({ status: "done" });
    expect(ack).toHaveBeenCalledTimes(1);
    expect(database.objectCalls).toContainEqual({
      kind: "deliverEvent",
      notebookId: olive.notebookId,
    });
    expect(await activityOf(olive)).toEqual([
      expect.objectContaining({
        eventId: made.eventId,
        kind: "created",
        title: "Apples",
        actor: expect.objectContaining({ name: "Olive" }),
      }),
    ]);
  });

  it("adds no second row when the same event is delivered again, and counts the repeat", async () => {
    const olive = await person("Olive");
    await create(olive, "Apples");
    const event = eventOf((await outbox(olive.notebookId))[0] as OutboxRow);
    await run([delivery(event).message]);
    const again = delivery(event);
    await run([again.message]);
    expect(again.ack).toHaveBeenCalled();
    expect(await activityOf(olive)).toHaveLength(1);
    expect(
      await count(
        "SELECT repeats AS n FROM processed_event WHERE consumer = 'activity' AND event_id = ?",
        event.id,
      ),
    ).toBe(1);
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM activity_event WHERE event_id = ?",
        event.id,
      ),
    ).toBe(1);
  });

  it("resynchronises when an event arrives ahead of earlier ones, and then ignores the earlier ones", async () => {
    const olive = await person("Olive");
    const made = await create(olive, "Apples");
    const second = await rename(olive, made.noteId, made.revision, "Pears");
    await archive(olive, made.noteId, second.revision);
    const events = (await outbox(olive.notebookId)).map(eventOf);
    expect(events.map((event) => event.data.notebookRevision)).toEqual([
      1, 2, 3,
    ]);

    // Only the third arrives. The first two are in the outbox, so they are applied first, in order.
    const db = (await import("drizzle-orm/d1")).drizzle(database.env.DB);
    expect(await applyEvent(db, events[2] as PublicNoteEvent)).toBe(
      "resynchronised",
    );
    expect((await activityOf(olive)).map((line) => line.kind)).toEqual([
      "archived",
      "renamed",
      "created",
    ]);
    expect(
      await count(
        "SELECT applied_revision AS n FROM activity_cursor WHERE notebook_id = ?",
        olive.notebookId,
      ),
    ).toBe(3);

    // The earlier ones then arrive late. Nothing is applied twice.
    expect(await applyEvent(db, events[0] as PublicNoteEvent)).toBe(
      "duplicate",
    );
    expect(await applyEvent(db, events[1] as PublicNoteEvent)).toBe(
      "duplicate",
    );
    expect(await activityOf(olive)).toHaveLength(3);
  });

  it("applies events in revision order however they arrive, and treats a membership gap as no gap", async () => {
    const olive = await person("Olive");
    const mel = await person("Mel");
    const made = await create(olive, "Apples");
    await share(olive, mel);
    const second = await rename(olive, made.noteId, made.revision, "Pears");
    await archive(olive, made.noteId, second.revision);
    const events = (await outbox(olive.notebookId)).map(eventOf);
    // Revision 2 was the membership change, so the events are 1, 3 and 4.
    expect(events.map((event) => event.data.notebookRevision)).toEqual([
      1, 3, 4,
    ]);

    for (const event of [...events].reverse()) {
      await run([delivery(event).message]);
    }
    expect((await activityOf(olive)).map((line) => line.kind)).toEqual([
      "archived",
      "renamed",
      "created",
    ]);
    // Mel is a member now and reads the same lines, with the actor's name and no email.
    const asMel = await mel.http.get(
      `/api/notebooks/${olive.notebookId}/activity`,
    );
    expect(asMel.status).toBe(200);
    expect(JSON.stringify(asMel.body)).not.toContain("@");
  });

  it("quarantines a malformed body and a forged event, acknowledges them, and carries on with the rest", async () => {
    const olive = await person("Olive");
    await create(olive, "Apples");
    const event = eventOf((await outbox(olive.notebookId))[0] as OutboxRow);
    const malformed = delivery({
      ...event,
      data: { ...event.data, title: undefined },
      extra: 1,
    });
    const forged = delivery({ ...event, id: crypto.randomUUID() });
    const good = delivery(event);
    const results = await run([
      malformed.message,
      forged.message,
      good.message,
    ]);

    expect(results.map((result) => result.status)).toEqual([
      "quarantined",
      "quarantined",
      "done",
    ]);
    for (const each of [malformed, forged, good]) {
      expect(each.ack).toHaveBeenCalledTimes(1);
      expect(each.retry).not.toHaveBeenCalled();
    }
    const { results: rows } = await database.env.DB.prepare(
      "SELECT consumer, event_id, reason, body FROM event_quarantine ORDER BY id DESC LIMIT 2",
    ).all<{
      consumer: string | null;
      event_id: string | null;
      reason: string;
      body: string;
    }>();
    expect(rows[1]?.reason).toMatch(/^malformed:/);
    expect(rows[1]?.event_id).toBe(event.id);
    expect(rows[1]?.body).toContain(event.id);
    expect(rows[0]?.reason).toMatch(/^unknown event/);
    expect(await activityOf(olive)).toHaveLength(1);
  });

  it("quarantines an event whose revision disagrees with the outbox row it names", async () => {
    const olive = await person("Olive");
    await create(olive, "Apples");
    const event = eventOf((await outbox(olive.notebookId))[0] as OutboxRow);
    const tampered = delivery({
      ...event,
      data: { ...event.data, notebookRevision: 7 },
    });
    const [result] = await run([tampered.message]);
    expect(result?.status).toBe("quarantined");
    expect(await activityOf(olive)).toEqual([]);
  });

  it("asks the queue to deliver again after a transient failure, and quarantines after MAX_DELIVERIES", async () => {
    const olive = await person("Olive");
    await create(olive, "Apples");
    const event = eventOf((await outbox(olive.notebookId))[0] as OutboxRow);
    const failing: EventConsumer = {
      name: "flaky",
      handle: () => Promise.reject(new Error("object unavailable")),
    };
    const consumers = [...eventConsumers.slice(0, 1), failing];

    // The activity effect commits first; the flaky one fails, so the message goes back.
    const first = delivery(event, 1);
    const [retried] = await run([first.message], database.env, consumers);
    expect(retried?.status).toBe("retry");
    expect(first.retry).toHaveBeenCalledTimes(1);
    expect(first.ack).not.toHaveBeenCalled();
    expect(await activityOf(olive)).toHaveLength(1);

    // The delivery that follows finds the activity done and succeeds with the live consumer.
    const second = delivery(event, 2);
    expect((await run([second.message]))[0]?.status).toBe("done");
    expect(second.ack).toHaveBeenCalled();
    expect(await activityOf(olive)).toHaveLength(1);

    // A delivery that has used up its attempts is quarantined instead of retried for ever.
    const last = delivery(event, MAX_DELIVERIES);
    const [gaveUp] = await run([last.message], database.env, consumers);
    expect(gaveUp?.status).toBe("quarantined");
    expect(last.ack).toHaveBeenCalled();
    expect(last.retry).not.toHaveBeenCalled();
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM event_quarantine WHERE reason LIKE 'exhausted%' AND event_id = ?",
        event.id,
      ),
    ).toBe(1);
  });

  it("is wired as the Worker's queue handler", async () => {
    const olive = await person("Olive");
    await create(olive, "Apples");
    const event = eventOf((await outbox(olive.notebookId))[0] as OutboxRow);
    const ack = vi.fn();
    await queue(
      {
        messages: [{ body: event, attempts: 1, ack, retry: vi.fn() }],
      } as never,
      database.env,
    );
    expect(ack).toHaveBeenCalledTimes(1);
    expect(await activityOf(olive)).toHaveLength(1);
  });
});

describe("reading a notebook's activity", () => {
  it("is for members: a stranger and a removed member are told the notebook doesn't exist", async () => {
    const olive = await person("Olive");
    const mel = await person("Mel");
    const sam = await person("Sam");
    await create(olive, "Apples");
    await share(olive, mel);
    await handle(olive);

    expect(
      (await mel.http.get(`/api/notebooks/${olive.notebookId}/activity`))
        .status,
    ).toBe(200);
    expect(
      (await sam.http.get(`/api/notebooks/${olive.notebookId}/activity`))
        .status,
    ).toBe(404);

    const members = await olive.http.get(
      `/api/notebooks/${olive.notebookId}/members`,
    );
    const removed = await olive.http.post(
      `/api/notebooks/${olive.notebookId}/members/${mel.id}/remove`,
      {
        json: {
          expectedRevision: (members.body as { membersRevision: number })
            .membersRevision,
        },
        key: key(),
      },
    );
    expect(removed.status).toBe(200);
    expect(
      (await mel.http.get(`/api/notebooks/${olive.notebookId}/activity`))
        .status,
    ).toBe(404);
    expect(
      (
        await new TestBrowser(createApp(), database.env).get(
          `/api/notebooks/${olive.notebookId}/activity`,
        )
      ).status,
    ).toBe(401);
  });

  it("is empty for your own notebook before anything has happened in it, and bounded by limit", async () => {
    const olive = await person("Olive");
    const empty = await olive.http.get(
      `/api/notebooks/${olive.notebookId}/activity`,
    );
    expect(empty.status).toBe(200);
    expect(empty.body).toEqual({ notebookId: olive.notebookId, items: [] });

    const made = await create(olive, "Apples");
    await rename(olive, made.noteId, made.revision, "Pears");
    await handle(olive);
    const one = await olive.http.get(
      `/api/notebooks/${olive.notebookId}/activity?limit=1`,
    );
    expect(
      (one.body as { items: { kind: string }[] }).items.map(
        (item) => item.kind,
      ),
    ).toEqual(["renamed"]);
    expect(
      (
        await olive.http.get(
          `/api/notebooks/${olive.notebookId}/activity?limit=51`,
        )
      ).status,
    ).toBe(400);
  });

  /** Runs the queue consumer over every event of the person's notebook. */
  async function handle(who: Person): Promise<void> {
    for (const row of await outbox(who.notebookId)) {
      await handleEventBatch(
        {
          messages: [
            {
              body: eventOf(row),
              attempts: 1,
              ack: () => undefined,
              retry: () => undefined,
            },
          ],
        },
        database.env,
        eventConsumers,
      );
    }
  }
});
