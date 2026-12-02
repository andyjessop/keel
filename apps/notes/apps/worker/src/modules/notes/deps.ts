import type { DrizzleD1Database } from "drizzle-orm/d1";

/** A Drizzle client over D1, keeping the D1 binding its batches need. */
export type Database = DrizzleD1Database & { $client: D1Database };

/**
 * What the note operations depend on, supplied where a request begins. The
 * actor and the parsed input are arguments to each call, not dependencies.
 */
export interface NotesDeps {
  db: Database;
  /** Milliseconds since the epoch. */
  now: () => number;
  /** A new opaque note id, matching the contract's `noteId`. */
  newNoteId: () => string;
  /** A new event id, one per write attempt. */
  newEventId: () => string;
}

/** The standard dependencies for a request. */
export function systemDeps(db: Database): NotesDeps {
  return {
    db,
    now: Date.now,
    newNoteId: () => {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      let text = "";
      for (const byte of bytes) {
        text += String.fromCharCode(byte);
      }
      return btoa(text)
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replace(/=+$/, "");
    },
    newEventId: () => crypto.randomUUID(),
  };
}
