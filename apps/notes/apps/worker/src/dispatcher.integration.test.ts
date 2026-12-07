import type { PublicNoteEvent } from "@keel-notes/contracts/notes";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Bindings } from "./env.ts";
import {
  dispatchOutbox,
  InjectedCrash,
  LEASE_MS_DEFAULT,
  MAX_ATTEMPTS,
} from "./modules/events/public.ts";
import { createTestDatabase, type TestDatabase } from "./testing/database.ts";
import { createWorld, eventOf, type World } from "./testing/people.ts";

/**
 * The outbox dispatcher against a real D1 (workerd, through Wrangler's
 * platform proxy) and a recording queue. The clock is passed in, so a lease
 * or a backoff is passed by moving it, not by waiting. Every test in this
 * file shares one database, and each makes its own notebook.
 */
let database: TestDatabase;
let world: World;

beforeAll(async () => {
  database = await createTestDatabase();
  world = createWorld(database);
});
afterAll(() => database.dispose());

const outbox = (notebookId: string) => world.outbox(notebookId);

describe("the dispatcher", () => {
  async function fresh(count = 1) {
    const olive = await world.person("Olive");
    for (let i = 0; i < count; i += 1) {
      await world.create(olive, `Note ${i}`);
    }
    // Other tests share the queue double; only this notebook's events matter.
    return olive;
  }
  const sentFor = (notebookId: string): PublicNoteEvent[] =>
    database.events.sent.filter(
      (event) => event.data.notebookId === notebookId,
    );

  it("sends pending rows to the queue and marks each sent only after the queue accepted it", async () => {
    const olive = await fresh(2);
    const report = await dispatchOutbox(database.env);
    expect(report.sent).toBeGreaterThanOrEqual(2);
    const rows = await outbox(olive.notebookId);
    expect(rows.map((row) => row.status)).toEqual(["sent", "sent"]);
    expect(rows.every((row) => row.claimed_until === null)).toBe(true);
    // What was sent is the stored event, unchanged.
    expect(sentFor(olive.notebookId)).toEqual(rows.map(eventOf));
  });

  it("leaves a row pending, with its error and a later attempt time, when the queue refuses it", async () => {
    const olive = await fresh();
    database.events.failWith = new Error("queue unavailable");
    const t0 = 5_000_000_000_000;
    const failed = await dispatchOutbox(database.env, { now: () => t0 });
    database.events.failWith = undefined;
    expect(failed.retried).toBeGreaterThanOrEqual(1);
    const [row] = await outbox(olive.notebookId);
    expect(row).toMatchObject({
      status: "pending",
      attempts: 1,
      last_error: "queue unavailable",
      claimed_until: null,
    });
    expect(row?.next_attempt_at).toBeGreaterThan(t0);
    expect(sentFor(olive.notebookId)).toHaveLength(0);

    // Before the backoff has passed it is not tried; after it, it is sent.
    await dispatchOutbox(database.env, { now: () => t0 + 1 });
    expect(sentFor(olive.notebookId)).toHaveLength(0);
    await dispatchOutbox(database.env, { now: () => t0 + 10 * 60_000 });
    expect(sentFor(olive.notebookId)).toHaveLength(1);
    expect((await outbox(olive.notebookId))[0]?.status).toBe("sent");
  });

  it("claims a bounded batch, so a backlog takes several rounds", async () => {
    const olive = await fresh(23);
    // One round claims at most 20 rows across all notebooks.
    const one = await dispatchOutbox(database.env, { rounds: 1 });
    expect(one.claimed).toBeLessThanOrEqual(20);
    await dispatchOutbox(database.env, { rounds: 10 });
    expect(
      (await outbox(olive.notebookId)).every((row) => row.status === "sent"),
    ).toBe(true);
    expect(sentFor(olive.notebookId)).toHaveLength(23);
  });

  it("sends again after a crash between the send and the mark, once the lease has run out", async () => {
    const olive = await fresh();
    const t0 = 6_000_000_000_000;
    const crashing = {
      ...database.env,
      FAULT_CRASH_AFTER_SEND: "1",
    } as Bindings;
    await expect(
      dispatchOutbox(crashing, { now: () => t0 }),
    ).rejects.toBeInstanceOf(InjectedCrash);
    // The queue has the event, and the row is still pending and claimed.
    expect(sentFor(olive.notebookId)).toHaveLength(1);
    const [claimed] = await outbox(olive.notebookId);
    expect(claimed?.status).toBe("pending");
    expect(claimed?.claimed_until).toBe(t0 + LEASE_MS_DEFAULT);

    // While the lease holds, nobody else sends it.
    await dispatchOutbox(database.env, { now: () => t0 + 1_000 });
    expect(sentFor(olive.notebookId)).toHaveLength(1);

    // After it expires the row is sent again: a duplicate, with the same identity.
    await dispatchOutbox(database.env, {
      now: () => t0 + LEASE_MS_DEFAULT + 1,
    });
    const copies = sentFor(olive.notebookId);
    expect(copies).toHaveLength(2);
    expect(copies[1]).toEqual(copies[0]);
    const [done] = await outbox(olive.notebookId);
    expect(done).toMatchObject({ status: "sent", attempts: 2 });
  });

  it("gives up on a row after MAX_ATTEMPTS and leaves it failed, with the reason, for an operator", async () => {
    const olive = await fresh();
    database.events.failWith = new Error("still down");
    let clock = 7_000_000_000_000;
    for (let attempt = 0; attempt < MAX_ATTEMPTS + 2; attempt += 1) {
      clock += 24 * 3_600_000;
      await dispatchOutbox(database.env, { now: () => clock });
    }
    database.events.failWith = undefined;
    const [row] = await outbox(olive.notebookId);
    expect(row).toMatchObject({
      status: "failed",
      attempts: MAX_ATTEMPTS,
      last_error: "still down",
    });
    // It is not tried again, even once the queue is back.
    await dispatchOutbox(database.env, { now: () => clock + 24 * 3_600_000 });
    expect(sentFor(olive.notebookId)).toHaveLength(0);
  });
});
