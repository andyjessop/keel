import { assign, setup, transition } from "xstate";
import { z } from "zod";

/**
 * The lifecycle of one timed hold: a person takes something for a while, may
 * renew it or confirm it before the deadline, and loses it if the deadline
 * passes. Nothing here is specific to a product, and nothing here writes
 * anywhere. This file decides what is legal and which refusal to report;
 * `store.ts` enforces the same table in SQL.
 *
 * Two rules keep it honest:
 *
 * - Time is an input. No rule reads a clock. A deadline has passed when
 *   `now >= deadline`, so the instant itself counts as expired.
 * - Every granted change raises `generation` by one. A timer names the
 *   generation it was scheduled for, so a timer for an older hold, or an
 *   older period of the same hold, finds a record that has moved on and does
 *   nothing.
 */

/** The stored phase. A hold with no record at all is `none`. */
export type Phase = "none" | "held" | "confirmed" | "expired";

/**
 * What the database holds, and the only thing the machine is rebuilt from.
 * `deadline` is milliseconds since the epoch. A held hold has one, a
 * confirmed hold has none, and an expired hold keeps the one it lapsed at.
 */
export const holdRecord = z
  .strictObject({
    phase: z.enum(["held", "confirmed", "expired"]),
    generation: z.int().min(1),
    deadline: z.int().nullable(),
  })
  .refine(
    (record) =>
      record.phase === "held"
        ? record.deadline !== null
        : record.phase === "confirmed"
          ? record.deadline === null
          : true,
    { message: "A held hold has a deadline and a confirmed one has none." },
  );
export type HoldRecord = z.infer<typeof holdRecord>;

export type HoldEvent =
  | { type: "hold"; now: number; period: number }
  | { type: "renew"; now: number; period: number }
  | { type: "confirm"; now: number }
  /** The timer for one particular generation of a hold. */
  | { type: "expire"; now: number; generation: number };

export type Refusal =
  | "already_held"
  | "already_confirmed"
  | "hold_expired"
  | "no_hold";

/** What the machine decided about one event. */
export type Verdict =
  | { kind: "granted" }
  | { kind: "refused"; code: Refusal }
  /** Nothing to do: an early or obsolete timer, or a repeat that changes nothing. */
  | { kind: "ignored" };

interface Context {
  generation: number;
  deadline: number | null;
  verdict: Verdict;
}

interface Args {
  context: Context;
  event: HoldEvent;
}

const granted: Verdict = { kind: "granted" };
const ignored: Verdict = { kind: "ignored" };
const refusedWith = (code: Refusal): Verdict => ({ kind: "refused", code });

// The machine is built with `setup`, so its guards and actions have names and
// types, and the states below refer to them by name. Keel's lint rules ask for
// named actions, and it also makes the transition table readable in the
// machine: each row of the table is one entry under `on`.
const holdMachine = setup({
  types: {} as { context: Context; events: HoldEvent },
  guards: {
    // The deadline has passed at the moment of the event.
    deadlinePassed: ({ context, event }: Args) =>
      context.deadline !== null && event.now >= context.deadline,
    // An expiry that must change nothing: it names an older generation, or it
    // woke before the deadline.
    obsoleteExpiry: ({ context, event }: Args) =>
      event.type === "expire" &&
      (context.generation !== event.generation ||
        context.deadline === null ||
        event.now < context.deadline),
  },
  actions: {
    grantHold: assign({
      generation: ({ context }: Args) => context.generation + 1,
      deadline: ({ event }: Args) =>
        event.type === "hold" || event.type === "renew"
          ? event.now + event.period
          : null,
      verdict: granted,
    }),
    grantConfirmation: assign({
      generation: ({ context }: Args) => context.generation + 1,
      deadline: null,
      verdict: granted,
    }),
    release: assign({
      generation: ({ context }: Args) => context.generation + 1,
      verdict: granted,
    }),
    refuseAlreadyHeld: assign({ verdict: refusedWith("already_held") }),
    refuseAlreadyConfirmed: assign({
      verdict: refusedWith("already_confirmed"),
    }),
    refuseHoldExpired: assign({ verdict: refusedWith("hold_expired") }),
    refuseNoHold: assign({ verdict: refusedWith("no_hold") }),
    ignore: assign({ verdict: ignored }),
  },
}).createMachine({
  id: "hold",
  initial: "none",
  context: { generation: 0, deadline: null, verdict: ignored },
  states: {
    none: {
      on: {
        hold: { target: "held", actions: "grantHold" },
        renew: { actions: "refuseNoHold" },
        confirm: { actions: "refuseNoHold" },
        expire: { actions: "ignore" },
      },
    },
    held: {
      on: {
        // A new hold while the old one is live is refused. Once the old one has
        // lapsed it is as good as expired, so the person may hold again.
        hold: [
          {
            guard: "deadlinePassed",
            target: "held",
            reenter: true,
            actions: "grantHold",
          },
          { actions: "refuseAlreadyHeld" },
        ],
        // A refusal changes nothing, not even the phase. A lapsed hold is moved
        // to `expired` only by an expiry, which is the one event allowed to.
        renew: [
          { guard: "deadlinePassed", actions: "refuseHoldExpired" },
          { target: "held", reenter: true, actions: "grantHold" },
        ],
        confirm: [
          { guard: "deadlinePassed", actions: "refuseHoldExpired" },
          { target: "confirmed", actions: "grantConfirmation" },
        ],
        expire: [
          { guard: "obsoleteExpiry", actions: "ignore" },
          { target: "expired", actions: "release" },
        ],
      },
    },
    confirmed: {
      on: {
        hold: { actions: "refuseAlreadyConfirmed" },
        renew: { actions: "refuseAlreadyConfirmed" },
        // Confirming again is the same answer, not a second confirmation.
        confirm: { actions: "ignore" },
        expire: { actions: "ignore" },
      },
    },
    expired: {
      on: {
        hold: { target: "held", actions: "grantHold" },
        renew: { actions: "refuseHoldExpired" },
        confirm: { actions: "refuseHoldExpired" },
        expire: { actions: "ignore" },
      },
    },
  },
});

export interface Decision {
  verdict: Verdict;
  /** The record after the verdict is applied. `null` while no hold exists. */
  next: HoldRecord | null;
}

/**
 * Decides what one event does to one hold. Pure: no clock, no storage, no
 * effects. `stored` is what the database returned (parse it with `holdRecord`
 * first), or `null` when the hold has no record yet.
 *
 * The machine is rebuilt from the record on every call with `resolveState`,
 * so a restarted Worker, or a different Worker, decides exactly as the first
 * one would. Nothing about the hold lives in memory between calls.
 */
export function decide(stored: HoldRecord | null, event: HoldEvent): Decision {
  const start = holdMachine.resolveState({
    value: stored?.phase ?? "none",
    context: {
      generation: stored?.generation ?? 0,
      deadline: stored?.deadline ?? null,
      verdict: ignored,
    },
  });
  const [after] = transition(holdMachine, start, event);
  const phase = String(after.value) as Phase;
  return {
    verdict: after.context.verdict,
    next:
      phase === "none"
        ? null
        : {
            phase,
            generation: after.context.generation,
            deadline: after.context.deadline,
          },
  };
}

/**
 * What a reader should show. A held hold whose deadline has passed is
 * expired for every reader at once, whether or not an expiry has been
 * delivered yet, so what the person sees and what capacity counts never
 * depend on a timer firing.
 */
export function effectivePhase(stored: HoldRecord | null, now: number): Phase {
  if (stored === null) {
    return "none";
  }
  if (
    stored.phase === "held" &&
    stored.deadline !== null &&
    now >= stored.deadline
  ) {
    return "expired";
  }
  return stored.phase;
}
