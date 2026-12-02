import {
  type PublicNoteEvent,
  publicNoteEvent,
} from "@keel-notes/contracts/notes";
import type { Context } from "hono";

import type { AppEnv, Bindings } from "../../env.ts";

/** Rows claimed per round. A round is one D1 statement and at most this many queue sends. */
export const BATCH_SIZE = 20;
/** Rounds one invocation may run, so a backlog is worked off over several invocations, never in one unbounded loop. */
export const ROUNDS_PER_RUN = 5;
export const ROUNDS_PER_SWEEP = 25;
/** How long a claim lasts unless `EVENTS_LEASE_MS` says otherwise. */
export const LEASE_MS_DEFAULT = 30_000;
/** A row sent this many times without being marked sent becomes `failed`. */
export const MAX_ATTEMPTS = 8;

type DispatchBindings = Pick<
  Bindings,
  "DB" | "EVENTS" | "EVENTS_LEASE_MS" | "FAULT_CRASH_AFTER_SEND"
>;

export interface DispatchOptions {
  now?: () => number;
  /** How many rounds of `BATCH_SIZE` rows to work through. */
  rounds?: number;
}

export interface DispatchReport {
  /** Rows claimed, counting a row once per claim. */
  claimed: number;
  /** Rows the queue accepted and that were then marked sent. */
  sent: number;
  /** Sends that failed and were scheduled to be tried again. */
  retried: number;
  /** Rows given up on, now `failed`, for an operator. */
  exhausted: number;
}

interface Claimed {
  event_id: string;
  payload: string;
  attempts: number;
}

/** Thrown by the failure switch to stand in for a dispatcher that died after sending. */
export class InjectedCrash extends Error {
  constructor() {
    super(
      "FAULT_CRASH_AFTER_SEND: the dispatcher stopped after sending and before marking the row sent.",
    );
  }
}

const backoffMs = (attempts: number): number =>
  Math.min(5_000 * 2 ** Math.max(attempts - 1, 0), 300_000);

/**
 * Sends pending outbox rows to the queue.
 *
 * It first retires rows that have run out of attempts (`failed`, with the
 * reason, where an operator can see them), then repeats: claim a bounded
 * batch for a lease, send each row, and mark it sent only after the queue
 * has accepted it. A row is claimed with one `UPDATE ... RETURNING` that
 * also takes any row whose earlier claim has expired, so the same code
 * serves the after-commit call and the cron sweep.
 *
 * What a crash can do. If the process dies after a send and before the mark,
 * the row stays claimed, its lease runs out, and it is sent again: the
 * consumer receives a duplicate, and it is built to ignore one. If it dies
 * before the send, the row is sent after the lease. A row is never marked
 * sent without the queue having accepted it.
 */
export async function dispatchOutbox(
  env: DispatchBindings,
  options: DispatchOptions = {},
): Promise<DispatchReport> {
  const now = options.now ?? Date.now;
  const leaseMs = Number(env.EVENTS_LEASE_MS) || LEASE_MS_DEFAULT;
  const report: DispatchReport = {
    claimed: 0,
    sent: 0,
    retried: 0,
    exhausted: 0,
  };

  const retired = await env.DB.prepare(
    `UPDATE event_outbox
        SET status = 'failed', claimed_until = NULL, claim_token = NULL,
            last_error = COALESCE(last_error, 'The claim expired after the last attempt.')
      WHERE status = 'pending' AND attempts >= ?1
        AND (claimed_until IS NULL OR claimed_until <= ?2)`,
  )
    .bind(MAX_ATTEMPTS, now())
    .run();
  report.exhausted = retired.meta.changes;

  for (let round = 0; round < (options.rounds ?? ROUNDS_PER_RUN); round += 1) {
    const token = crypto.randomUUID();
    const claimedAt = now();
    const { results } = await env.DB.prepare(
      `UPDATE event_outbox
          SET claim_token = ?1, claimed_until = ?2, attempts = attempts + 1
        WHERE event_id IN (
          SELECT event_id FROM event_outbox
           WHERE status = 'pending' AND next_attempt_at <= ?3
             AND attempts < ?4
             AND (claimed_until IS NULL OR claimed_until <= ?3)
           ORDER BY created_at, notebook_id, revision
           LIMIT ?5)
        RETURNING event_id, payload, attempts`,
    )
      .bind(token, claimedAt + leaseMs, claimedAt, MAX_ATTEMPTS, BATCH_SIZE)
      .all<Claimed>();
    if (results.length === 0) {
      break;
    }
    report.claimed += results.length;
    for (const row of results) {
      await sendRow(env, row, token, now, report);
    }
  }
  return report;
}

async function sendRow(
  env: DispatchBindings,
  row: Claimed,
  token: string,
  now: () => number,
  report: DispatchReport,
): Promise<void> {
  let event: PublicNoteEvent;
  try {
    event = publicNoteEvent.parse(JSON.parse(row.payload));
  } catch (error) {
    // A payload that doesn't match the contract will never become sendable.
    await giveUp(
      env,
      row,
      token,
      `The stored event is not valid: ${message(error)}`,
    );
    report.exhausted += 1;
    return;
  }
  try {
    await env.EVENTS.send(event, { contentType: "json" });
  } catch (error) {
    await env.DB.prepare(
      `UPDATE event_outbox
          SET claimed_until = NULL, claim_token = NULL, next_attempt_at = ?1, last_error = ?2
        WHERE event_id = ?3 AND claim_token = ?4 AND status = 'pending'`,
    )
      .bind(
        now() + backoffMs(row.attempts),
        message(error),
        row.event_id,
        token,
      )
      .run();
    report.retried += 1;
    return;
  }
  if (env.FAULT_CRASH_AFTER_SEND === "1" && row.attempts === 1) {
    // The message is on the queue and the row is still claimed: exactly the
    // state a dispatcher that died here leaves behind.
    throw new InjectedCrash();
  }
  const marked = await env.DB.prepare(
    `UPDATE event_outbox
        SET status = 'sent', sent_at = ?1, claimed_until = NULL, claim_token = NULL, last_error = NULL
      WHERE event_id = ?2 AND claim_token = ?3 AND status = 'pending'`,
  )
    .bind(now(), row.event_id, token)
    .run();
  if (marked.meta.changes > 0) {
    report.sent += 1;
  }
}

async function giveUp(
  env: DispatchBindings,
  row: Claimed,
  token: string,
  reason: string,
): Promise<void> {
  await env.DB.prepare(
    `UPDATE event_outbox
        SET status = 'failed', claimed_until = NULL, claim_token = NULL, last_error = ?1
      WHERE event_id = ?2 AND claim_token = ?3`,
  )
    .bind(reason, row.event_id, token)
    .run();
}

function message(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 500);
}

/**
 * Runs the dispatcher after the response is decided, through `waitUntil`, so
 * a commit is announced at once without making the caller wait for the queue.
 * It is an optimisation: whatever it misses, the cron sweep sends.
 */
export function dispatchAfterCommit(c: Context<AppEnv>): void {
  if (c.env.FAULT_SKIP_AFTER_COMMIT_DISPATCH === "1") {
    // Test-only switch: leave the rows for the cron sweep, as if the Worker had died.
    return;
  }
  const work = dispatchOutbox(c.env).then(
    () => undefined,
    (error: unknown) => {
      console.error(`[${c.get("requestId")}] outbox dispatch stopped`, error);
    },
  );
  try {
    c.executionCtx.waitUntil(work);
  } catch {
    // No execution context (a test calling the app directly): the promise runs on its own.
  }
}
