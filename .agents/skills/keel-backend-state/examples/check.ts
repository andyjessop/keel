import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import {
  decide,
  effectivePhase,
  type HoldEvent,
  type HoldRecord,
  holdRecord,
} from "./machine.ts";
import {
  execute,
  guardedWrite,
  openStore,
  readHold,
  sweep,
  timerFor,
} from "./store.ts";
import { PERIOD, T0, table } from "./table.ts";

/**
 * Run with `node --experimental-strip-types check.ts` (Node 22 or later), or
 * `npm run check:examples` from the Keel repository root, which resolves
 * `xstate` and `zod` from the root install. `node:sqlite` is real SQLite, the
 * engine D1 and Durable Object storage use, so a row that passes here has met
 * the same SQL a Worker would run.
 *
 * Three claims are checked, and each would fail if its rule were removed:
 *
 * 1. The machine gives every row of the table its verdict and next record.
 * 2. SQL alone, with no help from the machine, writes exactly the rows the
 *    machine grants, and changes nothing for any other row.
 * 3. A hold survives restarts, and a timer for an older generation cannot
 *    release a hold that has moved on.
 */

const ID = "hold-1";

/** Puts a record in the table exactly as given, bypassing the machine. */
function seed(path: string, record: HoldRecord | null): void {
  const db = openStore(path);
  db.exec("DELETE FROM hold");
  if (record !== null) {
    db.prepare(
      "INSERT INTO hold (id, phase, generation, deadline) VALUES (:id, :phase, :generation, :deadline)",
    ).run({ id: ID, ...record });
  }
  db.close();
}

function withStore<T>(run: (path: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "keel-hold-"));
  try {
    return run(join(dir, "hold.sqlite"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** One step of a story: open the store, do one thing, close it. Closing and reopening is the restart. */
function step<T>(
  path: string,
  run: (db: ReturnType<typeof openStore>) => T,
): T {
  const db = openStore(path);
  try {
    return run(db);
  } finally {
    db.close();
  }
}

describe("the table is complete", () => {
  test("every phase meets every event at least once", () => {
    const seen = new Set(
      table.map((row) => `${row.from?.phase ?? "none"}/${row.event.type}`),
    );
    for (const phase of ["none", "held", "confirmed", "expired"]) {
      for (const event of ["hold", "renew", "confirm", "expire"]) {
        assert.ok(
          seen.has(`${phase}/${event}`),
          `no row for ${phase} meeting ${event}`,
        );
      }
    }
  });

  test("every record in the table is one the store would accept", () => {
    for (const row of table) {
      for (const record of [row.from, row.next]) {
        if (record !== null) {
          holdRecord.parse(record);
        }
      }
    }
  });
});

describe("the machine decides every row", () => {
  for (const row of table) {
    test(row.name, () => {
      const before = structuredClone(row.from);
      const decision = decide(row.from, row.event);
      assert.deepEqual(decision.verdict, row.verdict);
      assert.deepEqual(
        decision.next ?? null,
        row.verdict.kind === "granted" ? row.next : row.from,
      );
      assert.deepEqual(
        row.from,
        before,
        "decide must not change what it was given",
      );
      assert.deepEqual(
        decide(row.from, row.event),
        decision,
        "the same inputs decide the same",
      );
    });
  }
});

describe("SQL alone enforces every row", () => {
  for (const row of table) {
    test(row.name, () =>
      withStore((path) => {
        seed(path, row.from);
        const db = openStore(path);
        // No machine here: the statement is given the stored generation, as a
        // writer that had just read the record would give it.
        const wrote = guardedWrite(
          db,
          ID,
          row.from?.generation ?? 0,
          row.event,
        );
        assert.equal(
          wrote,
          row.verdict.kind === "granted",
          "the write must happen exactly when the table grants it",
        );
        assert.deepEqual(
          readHold(db, ID),
          row.next,
          "the stored record must be the table's next record",
        );
        db.close();
      }),
    );

    test(`${row.name}, through read-decide-write`, () =>
      withStore((path) => {
        seed(path, row.from);
        const db = openStore(path);
        const outcome = execute(db, ID, row.event);
        assert.deepEqual(outcome.verdict, row.verdict);
        assert.deepEqual(outcome.record, row.next);
        db.close();
      }));
  }
});

describe("a hold survives a restart", () => {
  test("a timer for an older generation does not release a renewed hold", () =>
    withStore((path) => {
      // Hold, then renew, restarting the process between every step.
      const first = step(path, (db) =>
        execute(db, ID, { type: "hold", now: T0, period: PERIOD }),
      );
      assert.equal(first.record?.generation, 1);
      const timerOne = timerFor(ID, first.record as HoldRecord);
      assert.ok(timerOne);

      const renewed = step(path, (db) =>
        execute(db, ID, { type: "renew", now: T0 + 1, period: PERIOD }),
      );
      assert.equal(renewed.record?.generation, 2);
      const timerTwo = timerFor(ID, renewed.record as HoldRecord);
      assert.ok(timerTwo);

      // Both deadlines have now passed. The first period's timer arrives late
      // and must change nothing, because it names a generation that is gone.
      const late = T0 + 1 + PERIOD + 10;
      const stale = step(path, (db) =>
        execute(db, ID, {
          type: "expire",
          now: late,
          generation: timerOne.generation,
        }),
      );
      assert.deepEqual(stale.verdict, { kind: "ignored" });
      assert.deepEqual(
        step(path, (db) => readHold(db, ID)),
        { phase: "held", generation: 2, deadline: T0 + 1 + PERIOD },
      );

      // The timer for the current generation releases it, once.
      const current = step(path, (db) =>
        execute(db, ID, {
          type: "expire",
          now: late,
          generation: timerTwo.generation,
        }),
      );
      assert.deepEqual(current.verdict, { kind: "granted" });
      assert.equal(current.record?.phase, "expired");
      const repeat = step(path, (db) =>
        execute(db, ID, {
          type: "expire",
          now: late,
          generation: timerTwo.generation,
        }),
      );
      assert.deepEqual(repeat.verdict, { kind: "ignored" });

      // Confirming after the deadline is refused, even though no timer had run when it was asked.
      const confirm = step(path, (db) =>
        execute(db, ID, { type: "confirm", now: late }),
      );
      assert.deepEqual(confirm.verdict, {
        kind: "refused",
        code: "hold_expired",
      });
    }));

  test("a confirmed hold stays confirmed when its timers arrive", () =>
    withStore((path) => {
      const held = step(path, (db) =>
        execute(db, ID, { type: "hold", now: T0, period: PERIOD }),
      );
      step(path, (db) => execute(db, ID, { type: "confirm", now: T0 + 1 }));
      const generation = (held.record as HoldRecord).generation;
      const late = step(path, (db) =>
        execute(db, ID, { type: "expire", now: T0 + PERIOD + 1, generation }),
      );
      assert.deepEqual(late.verdict, { kind: "ignored" });
      assert.equal(step(path, (db) => readHold(db, ID))?.phase, "confirmed");
    }));

  test("the sweep releases a hold whose timer was lost, and only once", () =>
    withStore((path) => {
      step(path, (db) =>
        execute(db, ID, { type: "hold", now: T0, period: PERIOD }),
      );
      // The timer was never delivered. Nothing has changed yet.
      assert.equal(
        step(path, (db) => sweep(db, T0 + PERIOD - 1)),
        0,
      );
      assert.equal(
        step(path, (db) => sweep(db, T0 + PERIOD)),
        1,
      );
      assert.equal(
        step(path, (db) => sweep(db, T0 + PERIOD)),
        0,
      );
      assert.equal(step(path, (db) => readHold(db, ID))?.phase, "expired");
    }));
});

describe("two writers that read the same record", () => {
  test("only one of them changes it", () =>
    withStore((path) => {
      const held: HoldRecord = {
        phase: "held",
        generation: 1,
        deadline: T0 + PERIOD,
      };
      seed(path, held);
      const db = openStore(path);
      // Both read generation 1. One renews and one confirms; the first to write wins.
      assert.equal(
        guardedWrite(db, ID, 1, { type: "renew", now: T0, period: PERIOD }),
        true,
      );
      assert.equal(
        guardedWrite(db, ID, 1, { type: "confirm", now: T0 }),
        false,
      );
      assert.deepEqual(readHold(db, ID), {
        phase: "held",
        generation: 2,
        deadline: T0 + PERIOD,
      });
      db.close();
    }));

  test("only one of them takes the first hold", () =>
    withStore((path) => {
      const db = openStore(path);
      const event: HoldEvent = { type: "hold", now: T0, period: PERIOD };
      assert.equal(guardedWrite(db, ID, 0, event), true);
      assert.equal(guardedWrite(db, ID, 0, event), false);
      assert.equal(readHold(db, ID)?.generation, 1);
      db.close();
    }));
});

describe("what is stored is checked on the way in and out", () => {
  test("a record of an impossible shape is refused before the machine sees it", () => {
    assert.throws(() =>
      holdRecord.parse({ phase: "held", generation: 1, deadline: null }),
    );
    assert.throws(() =>
      holdRecord.parse({ phase: "confirmed", generation: 1, deadline: 5 }),
    );
    assert.throws(() =>
      holdRecord.parse({ phase: "paused", generation: 1, deadline: 5 }),
    );
    assert.throws(() =>
      holdRecord.parse({ phase: "held", generation: 0, deadline: 5 }),
    );
  });

  test("the table refuses the same shapes", () =>
    withStore((path) => {
      const db = openStore(path);
      assert.throws(() =>
        db.exec("INSERT INTO hold VALUES ('x', 'held', 1, NULL)"),
      );
      assert.throws(() =>
        db.exec("INSERT INTO hold VALUES ('x', 'confirmed', 1, 5)"),
      );
      db.close();
    }));

  test("a lapsed hold reads as expired before any timer has run", () => {
    const held: HoldRecord = { phase: "held", generation: 1, deadline: T0 };
    assert.equal(effectivePhase(held, T0 - 1), "held");
    assert.equal(effectivePhase(held, T0), "expired");
    assert.equal(effectivePhase(null, T0), "none");
  });
});
