import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Context } from "hono";

import type { AppEnv } from "../../env.ts";
import { dispatchAfterCommit } from "../events/public.ts";
import { publishChange } from "../notebooks/public.ts";
import { notes } from "./schema.ts";

/**
 * What happens once a change has committed and the response is decided. Two
 * things run after it, and neither is what makes the announcement reliable:
 *
 * - the outbox dispatcher sends the change's event to the queue now, rather
 *   than waiting for the next cron sweep;
 * - the notebook's live connections are told that the notebook moved, which
 *   is the fast path. If it never happens (the Worker dies, or the call
 *   fails) the event still reaches them through the queue consumer.
 *
 * The outbox row was written by the commit itself, so both are optimisations.
 * Every caller of a note-changing operation (an HTTP route, an MCP tool) does
 * this after the operation succeeds, so the page that is open sees the change
 * however it was made.
 */
export function announceNotebook(
  c: Context<AppEnv>,
  which: Parameters<typeof publishChange>[1],
): void {
  publishChange(c, which);
  dispatchAfterCommit(c);
}

/** A note's change is a change to its notebook. The notebook is looked up after the response is decided. */
export function announceNote(c: Context<AppEnv>, noteId: string): void {
  announceNotebook(c, async () => {
    const row = await drizzle(c.env.DB)
      .select({ notebookId: notes.notebookId })
      .from(notes)
      .where(eq(notes.id, noteId))
      .get();
    return row?.notebookId;
  });
}
