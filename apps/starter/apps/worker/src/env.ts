/** What Cloudflare binds to the Worker. Secrets come from `.dev.vars` locally. */
export interface Bindings {
  DB: D1Database;
}

/** Per-request values that middleware sets and handlers read. */
export interface Variables {
  requestId: string;
}

export interface AppEnv {
  Bindings: Bindings;
  Variables: Variables;
}
