import { DatabaseSync } from "node:sqlite";
import {
  decide,
  type HoldEvent,
  type HoldRecord,
  holdRecord,
  type Verdict,
} from "./machine.ts";

/**
 * The same lifecycle, enforced where concurrent writers meet. The machine in
 * `machine.ts` answers "what should happen?" from a copy of the record that
 * may already be stale. The statements here answer "is the record still what
 * that answer was based on?", and they are the only thing that changes it.
 *
 * It runs on `node:sqlite` so the example needs no install. The SQL is
 * SQLite's, which is what D1 and a Durable Object's storage speak. In a Worker
 * the same statements go through Drizzle, and "did it write?" is
 * `result.meta.changes > 0` instead of `changes > 0`.
 */

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS hold (
  id TEXT PRIMARY KEY,
  phase TEXT NOT NULL CHECK (phase IN ('held', 'confirmed', 'expired')),
  generation INTEGER NOT NULL CHECK (generation >= 1),
  deadline INTEGER,
  CHECK (phase <> 'held' OR deadline IS NOT NULL),
  CHECK (phase <> 'confirmed' OR deadline IS NULL)
)`;

/** Opens (or creates) the store at `path`. Opening it again is a restart. */
export function openStore(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec(SCHEMA);
  return db;
}

/** Reads a hold and checks the stored shape before anything trusts it. */
export function readHold(db: DatabaseSync, id: string): HoldRecord | null {
  const row = db
    .prepare("SELECT phase, generation, deadline FROM hold WHERE id = :id")
    .get({ id });
  return row === undefined ? null : holdRecord.parse({ ...row });
}

/**
 * One guarded write per event. Each statement restates, in SQL, the
 * conditions the machine's table puts on that event, and each requires the
 * generation the caller based its decision on. A statement that matches
 * nothing changes nothing, which is how two writers that read the same
 * record cannot both win: the first write raises the generation, so the
 * second no longer matches.
 *
 * Returns whether this call changed the hold.
 *
 * `readGeneration` is the generation of the record the decision was made
 * from (0 when there was no record). An expiry ignores it and uses the
 * generation its own timer names. That is the stale-timer rule: a timer for
 * generation 3 can release only a hold that is still at generation 3.
 */
export function guardedWrite(
  db: DatabaseSync,
  id: string,
  readGeneration: number,
  event: HoldEvent,
): boolean {
  switch (event.type) {
    case "hold":
      // Inserts the first hold, or takes over a lapsed one, but never a live
      // or confirmed one. The conflict branch is the whole rule.
      return (
        db
          .prepare(
            `INSERT INTO hold (id, phase, generation, deadline)
             VALUES (:id, 'held', 1, :deadline)
             ON CONFLICT (id) DO UPDATE SET
               phase = 'held',
               generation = hold.generation + 1,
               deadline = excluded.deadline
             WHERE hold.generation = :generation
               AND (hold.phase = 'expired'
                    OR (hold.phase = 'held' AND hold.deadline <= :now))`,
          )
          .run({
            id,
            deadline: event.now + event.period,
            generation: readGeneration,
            now: event.now,
          }).changes > 0
      );
    case "renew":
      return (
        db
          .prepare(
            `UPDATE hold SET generation = generation + 1, deadline = :deadline
             WHERE id = :id AND generation = :generation
               AND phase = 'held' AND deadline > :now`,
          )
          .run({
            id,
            deadline: event.now + event.period,
            generation: readGeneration,
            now: event.now,
          }).changes > 0
      );
    case "confirm":
      return (
        db
          .prepare(
            `UPDATE hold SET phase = 'confirmed', generation = generation + 1, deadline = NULL
             WHERE id = :id AND generation = :generation
               AND phase = 'held' AND deadline > :now`,
          )
          .run({ id, generation: readGeneration, now: event.now }).changes > 0
      );
    case "expire":
      return (
        db
          .prepare(
            `UPDATE hold SET phase = 'expired', generation = generation + 1
             WHERE id = :id AND generation = :generation
               AND phase = 'held' AND deadline <= :now`,
          )
          .run({ id, generation: event.generation, now: event.now }).changes > 0
      );
  }
}

export interface Outcome {
  verdict: Verdict;
  /** The hold as stored once this call has finished. */
  record: HoldRecord | null;
}

/**
 * Read, decide, write. If the guarded write matches nothing, another writer
 * got in between the read and the write, so read again and decide again from
 * what is there now. A few rounds are enough: each lost round means some
 * other writer made progress.
 */
export function execute(
  db: DatabaseSync,
  id: string,
  event: HoldEvent,
): Outcome {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const stored = readHold(db, id);
    const { verdict } = decide(stored, event);
    if (verdict.kind !== "granted") {
      return { verdict, record: stored };
    }
    if (guardedWrite(db, id, stored?.generation ?? 0, event)) {
      return { verdict, record: readHold(db, id) };
    }
  }
  throw new Error("The hold kept changing under this write.");
}

/**
 * What to schedule once a hold or a renewal has committed: a timer that says
 * "release this hold if it is still generation N". It is derived from the
 * record, so a timer that was never sent can be rebuilt from the table.
 */
export function timerFor(
  id: string,
  record: HoldRecord,
): { id: string; generation: number; runAt: number } | null {
  return record.phase === "held" && record.deadline !== null
    ? { id, generation: record.generation, runAt: record.deadline }
    : null;
}

/**
 * The repair path. Delivers the expiry for every hold whose deadline has
 * passed, at the generation each one is at now. It is safe to run at any
 * time, because delivering an expiry is.
 */
export function sweep(db: DatabaseSync, now: number): number {
  const overdue = db
    .prepare(
      "SELECT id, generation FROM hold WHERE phase = 'held' AND deadline <= :now",
    )
    .all({ now }) as { id: string; generation: number }[];
  let released = 0;
  for (const row of overdue) {
    const { verdict } = execute(db, row.id, {
      type: "expire",
      now,
      generation: row.generation,
    });
    if (verdict.kind === "granted") {
      released += 1;
    }
  }
  return released;
}
