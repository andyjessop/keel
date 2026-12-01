import type { Database } from "../../database.ts";

/**
 * What the notebook operations depend on, supplied where a request begins.
 * The actor and the parsed input are arguments to each call. `NotesDeps` has
 * these three too, so a caller that holds those can pass them straight in.
 */
export interface NotebooksDeps {
  db: Database;
  /** Milliseconds since the epoch. */
  now: () => number;
  /** A new event id, one per write attempt. */
  newEventId: () => string;
}

/** The standard dependencies for a request. */
export function systemDeps(db: Database): NotebooksDeps {
  return { db, now: Date.now, newEventId: () => crypto.randomUUID() };
}
