import type { NotebookObjectBase } from "./modules/notebooks/object.ts";
import type { Actor } from "./modules/session/public.ts";

/** What Cloudflare binds to the Worker. Secrets come from `.dev.vars` locally. */
export interface Bindings {
  DB: D1Database;
  /** One object per notebook, named by the notebook's id. It holds the notebook's live connections. */
  NOTEBOOK: DurableObjectNamespace<NotebookObjectBase>;
  /** Signs the Better Auth session cookie. */
  BETTER_AUTH_SECRET: string;
  /** Keys the HMAC that derives a session's CSRF token. */
  CSRF_SECRET: string;
  /** Extra origins allowed to send unsafe requests, comma separated. */
  TRUSTED_ORIGINS?: string;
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
