import { createApp } from "./app.ts";
import type { Bindings } from "./env.ts";
import { NotebookObjectBase } from "./modules/notebooks/object.ts";
import { firstPageProjection } from "./modules/notes/public.ts";
import { queue, scheduled } from "./queue.ts";

/**
 * The Durable Object Wrangler registers, one per notebook. The object lives
 * in the notebooks module but needs the notes module's first-page query, and
 * notes already imports notebooks, so the two are joined here, at the root.
 */
export class NotebookObject extends NotebookObjectBase {
  protected readonly firstPage = firstPageProjection;
}

/**
 * Worker entry point. `fetch` serves the API (and Wrangler serves the built
 * web client for every other path), `queue` consumes public note events, and
 * `scheduled` is the cron sweep of the outbox.
 */
const handler: ExportedHandler<Bindings, unknown> = {
  fetch: createApp().fetch,
  queue,
  scheduled,
};

export default handler;
