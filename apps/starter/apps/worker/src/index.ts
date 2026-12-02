import { createApp } from "./app.ts";
import type { Bindings } from "./env.ts";

/**
 * Worker entry point. `fetch` serves the API (and Wrangler serves the built
 * web client for every other path). A module that consumes a queue or runs on
 * a cron adds its `queue` or `scheduled` handler here.
 */
const handler: ExportedHandler<Bindings, unknown> = {
  fetch: createApp().fetch,
};

export default handler;
