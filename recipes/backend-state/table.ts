import type { HoldEvent, HoldRecord, Verdict } from "./machine.ts";

/**
 * The transition table, as data. It is the plain-language table in
 * `transition-table.md` of the `keel-backend-state` skill, written so a program
 * can run it: each row is one stored hold, one event and what must follow.
 * `check.ts` drives every row through the machine and through SQL, and checks
 * that every phase meets every event at least once.
 *
 * Times are fixed numbers so a row can sit exactly on a boundary: `T0` is the
 * moment of the event, and a deadline of `T0` has just passed.
 */
export const T0 = 1_000_000;
export const PERIOD = 600_000;

const held = (deadline: number, generation = 1): HoldRecord => ({
  phase: "held",
  generation,
  deadline,
});
const confirmed: HoldRecord = {
  phase: "confirmed",
  generation: 2,
  deadline: null,
};
const expired: HoldRecord = {
  phase: "expired",
  generation: 3,
  deadline: T0 - 1,
};

const hold: HoldEvent = { type: "hold", now: T0, period: PERIOD };
const renew: HoldEvent = { type: "renew", now: T0, period: PERIOD };
const confirm: HoldEvent = { type: "confirm", now: T0 };
const expire = (generation: number, now = T0): HoldEvent => ({
  type: "expire",
  now,
  generation,
});

const granted: Verdict = { kind: "granted" };
const ignored: Verdict = { kind: "ignored" };
const refused = (
  code: "already_held" | "already_confirmed" | "hold_expired" | "no_hold",
): Verdict => ({
  kind: "refused",
  code,
});

export interface Row {
  name: string;
  /** What is stored. `null` means the hold has no record yet. */
  from: HoldRecord | null;
  event: HoldEvent;
  verdict: Verdict;
  /** What is stored afterwards. Equal to `from` unless the verdict is granted. */
  next: HoldRecord | null;
}

export const table: Row[] = [
  // No record yet.
  {
    name: "none, hold",
    from: null,
    event: hold,
    verdict: granted,
    next: held(T0 + PERIOD),
  },
  {
    name: "none, renew",
    from: null,
    event: renew,
    verdict: refused("no_hold"),
    next: null,
  },
  {
    name: "none, confirm",
    from: null,
    event: confirm,
    verdict: refused("no_hold"),
    next: null,
  },
  {
    name: "none, expire",
    from: null,
    event: expire(1),
    verdict: ignored,
    next: null,
  },

  // Held. The deadline is what separates one answer from another.
  {
    name: "held, hold before the deadline",
    from: held(T0 + 5),
    event: hold,
    verdict: refused("already_held"),
    next: held(T0 + 5),
  },
  {
    name: "held, hold at the deadline",
    from: held(T0),
    event: hold,
    verdict: granted,
    next: held(T0 + PERIOD, 2),
  },
  {
    name: "held, renew before the deadline",
    from: held(T0 + 5),
    event: renew,
    verdict: granted,
    next: held(T0 + PERIOD, 2),
  },
  {
    name: "held, renew at the deadline",
    from: held(T0),
    event: renew,
    verdict: refused("hold_expired"),
    next: held(T0),
  },
  {
    name: "held, confirm before the deadline",
    from: held(T0 + 1),
    event: confirm,
    verdict: granted,
    next: { phase: "confirmed", generation: 2, deadline: null },
  },
  {
    name: "held, confirm at the deadline",
    from: held(T0),
    event: confirm,
    verdict: refused("hold_expired"),
    next: held(T0),
  },
  {
    name: "held, confirm after the deadline",
    from: held(T0 - 1),
    event: confirm,
    verdict: refused("hold_expired"),
    next: held(T0 - 1),
  },

  // Held, and a timer arrives. Only the timer for this generation, at or past the deadline, releases it.
  {
    name: "held, expiry for this generation at the deadline",
    from: held(T0, 4),
    event: expire(4),
    verdict: granted,
    next: { phase: "expired", generation: 5, deadline: T0 },
  },
  {
    name: "held, expiry for this generation before the deadline",
    from: held(T0 + 1, 4),
    event: expire(4),
    verdict: ignored,
    next: held(T0 + 1, 4),
  },
  {
    name: "held, expiry for an older generation, late",
    from: held(T0, 4),
    event: expire(3, T0 + 10),
    verdict: ignored,
    next: held(T0, 4),
  },
  {
    name: "held, expiry for a newer generation",
    from: held(T0, 4),
    event: expire(5, T0 + 10),
    verdict: ignored,
    next: held(T0, 4),
  },

  // Confirmed. Nothing but a repeat of the confirmation is a success, and it changes nothing.
  {
    name: "confirmed, hold",
    from: confirmed,
    event: hold,
    verdict: refused("already_confirmed"),
    next: confirmed,
  },
  {
    name: "confirmed, renew",
    from: confirmed,
    event: renew,
    verdict: refused("already_confirmed"),
    next: confirmed,
  },
  {
    name: "confirmed, confirm again",
    from: confirmed,
    event: confirm,
    verdict: ignored,
    next: confirmed,
  },
  {
    name: "confirmed, expire",
    from: confirmed,
    event: expire(2),
    verdict: ignored,
    next: confirmed,
  },

  // Expired.
  {
    name: "expired, hold",
    from: expired,
    event: hold,
    verdict: granted,
    next: held(T0 + PERIOD, 4),
  },
  {
    name: "expired, renew",
    from: expired,
    event: renew,
    verdict: refused("hold_expired"),
    next: expired,
  },
  {
    name: "expired, confirm",
    from: expired,
    event: confirm,
    verdict: refused("hold_expired"),
    next: expired,
  },
  {
    name: "expired, expire",
    from: expired,
    event: expire(3),
    verdict: ignored,
    next: expired,
  },
];
