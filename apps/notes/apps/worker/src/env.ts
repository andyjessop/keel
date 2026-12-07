import type { PublicNoteEvent } from "@keel-notes/contracts/notes";

import type { NotebookObjectBase } from "./modules/notebooks/object.ts";
import type { Actor } from "./modules/session/public.ts";

/** What Cloudflare binds to the Worker. Secrets come from `.dev.vars` locally. */
export interface Bindings {
  DB: D1Database;
  /** One object per notebook, named by the notebook's id. It holds the notebook's live connections. */
  NOTEBOOK: DurableObjectNamespace<NotebookObjectBase>;
  /** The queue public note events are published to. Its consumer is this Worker's `queue` handler. */
  EVENTS: Queue<PublicNoteEvent>;
  /**
   * The bucket attachments' bytes are kept in, under `attachments/<id>`. The
   * attachments module owns every read and write; D1 owns who may see what.
   */
  ATTACHMENTS: R2Bucket;
  /** How long a reservation lasts before the sweep may reclaim it, in milliseconds. Default one hour. */
  ATTACHMENT_RESERVATION_TTL_MS?: string;
  /** Signs the Better Auth session cookie. */
  BETTER_AUTH_SECRET: string;
  /** Keys the HMAC that derives a session's CSRF token. */
  CSRF_SECRET: string;
  /** Extra origins allowed to send unsafe requests, comma separated. */
  TRUSTED_ORIGINS?: string;
  /** How long a dispatcher's claim on an outbox row lasts, in milliseconds. Default 30000. */
  EVENTS_LEASE_MS?: string;
  /**
   * Test-only failure switches. They exist so a person or a test can break the
   * pipeline on purpose and watch it recover. Never set them anywhere but
   * `.dev.vars` or a test's own configuration: no deployed environment has them.
   *
   * `FAULT_CRASH_AFTER_SEND=1` makes the dispatcher stop, as if its process
   * died, right after it has sent a row for the first time and before it marks
   * the row sent. `FAULT_SKIP_LIVE_NOTIFY=1` turns off the after-commit
   * notification to the notebook's object, so only the queue path can deliver.
   * `FAULT_SKIP_AFTER_COMMIT_DISPATCH=1` turns off the dispatch that runs after
   * each commit, which strands the outbox rows as if the Worker had died right
   * after committing; only the cron sweep sends them.
   */
  FAULT_CRASH_AFTER_SEND?: string;
  FAULT_SKIP_LIVE_NOTIFY?: string;
  FAULT_SKIP_AFTER_COMMIT_DISPATCH?: string;
  /**
   * More test-only switches, for attachments. Each fires once for each
   * attachment and then lets that attachment's next attempt through, so a
   * person or a test can interrupt one upload and retry it.
   *
   * `FAULT_ATTACHMENT_FAIL_BEFORE_FINALISE=1` makes the finalise request fail
   * with a 503 after the stored bytes were checked and before anything is
   * written to D1: the state a Worker that died between R2 and D1 leaves.
   * `FAULT_ATTACHMENT_LOSE_FINALISE_REPLY=1` commits the finalise and then
   * answers 503, so the caller can't tell and replays its command.
   */
  FAULT_ATTACHMENT_FAIL_BEFORE_FINALISE?: string;
  FAULT_ATTACHMENT_LOSE_FINALISE_REPLY?: string;
}

/** Per-request values that middleware sets and handlers read. */
export interface Variables {
  requestId: string;
  /** Set by the session middleware on routes that need a signed-in person. */
  actor: Actor;
  /** The session's CSRF token, derived once for the response body. */
  csrfToken: string;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: Variables;
}
