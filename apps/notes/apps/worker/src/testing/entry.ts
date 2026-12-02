import type { PublicNoteEvent } from "@keel-notes/contracts/notes";

import type { Bindings } from "../env.ts";
import handler, { NotebookObject } from "../index.ts";
import { reclaimAttachments } from "../modules/attachments/public.ts";
import { dispatchOutbox } from "../modules/events/public.ts";

export { NotebookObject };

/**
 * The entry point integration tests run in workerd: the real Worker, wrapped
 * with two routes that exist only here. Production's `src/index.ts` has
 * neither, and Wrangler's own configuration never names this file.
 *
 * - `POST /__test/enqueue` puts a body on the real queue exactly as given, so
 *   a test can deliver something the dispatcher would never send (a malformed
 *   event, a duplicate, a later revision first).
 * - `POST /__test/dispatch` runs the dispatcher once, with an optional clock
 *   offset, and reports what happened. It is the cron sweep without waiting
 *   for a minute, and it answers 500 with the message when a failure switch
 *   makes the dispatcher stop.
 * - `POST /__test/reclaim` runs the attachment sweep once, with an optional
 *   clock offset, so a test can let a reservation run out without waiting.
 *   It is the cron's `reclaimAttachments`, unchanged.
 * - `GET /__test/objects` lists the keys R2 holds, so a test can see bytes the
 *   Worker's own routes would never show (an orphan, a reclaimed object).
 */
const entry: ExportedHandler<Bindings, unknown> = {
  ...handler,
  async fetch(
    request: Request,
    env: Bindings,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/__test/enqueue") {
      await env.EVENTS.send((await request.json()) as PublicNoteEvent);
      return new Response(null, { status: 204 });
    }
    if (request.method === "POST" && url.pathname === "/__test/dispatch") {
      const { offsetMs = 0 } = (await request.json()) as { offsetMs?: number };
      try {
        const report = await dispatchOutbox(env, {
          now: () => Date.now() + offsetMs,
        });
        return Response.json(report);
      } catch (error) {
        return new Response(
          error instanceof Error ? error.message : String(error),
          { status: 500 },
        );
      }
    }
    if (request.method === "POST" && url.pathname === "/__test/reclaim") {
      const { offsetMs = 0 } = (await request.json()) as { offsetMs?: number };
      return Response.json(
        await reclaimAttachments(env, { now: () => Date.now() + offsetMs }),
      );
    }
    if (request.method === "GET" && url.pathname === "/__test/objects") {
      const listed = await env.ATTACHMENTS.list({ limit: 1000 });
      return Response.json(listed.objects.map((object) => object.key).sort());
    }
    if (handler.fetch === undefined) {
      throw new Error("The Worker has no fetch handler.");
    }
    return handler.fetch(request as never, env, ctx) as Promise<Response>;
  },
};

export default entry;
