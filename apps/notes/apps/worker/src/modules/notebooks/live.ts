import type { OpenAPIHono } from "@hono/zod-openapi";
import { LIVE_CLOSE } from "@keel/live/server";
import type {
  RemoveMemberInput,
  RemoveMemberOutcome,
} from "@keel-notes/contracts/notebooks";
import { notebookId as notebookIdSchema } from "@keel-notes/contracts/notebooks";
import type { PublicNoteEvent } from "@keel-notes/contracts/notes";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Context } from "hono";

import type { AppEnv } from "../../env.ts";
import { problem } from "../../problem.ts";
import type { Actor } from "../session/public.ts";
import { allowedOrigins, sessionActor } from "../session/public.ts";
import { roleOf } from "./access.ts";
import { ACTOR_HEADER, NOTEBOOK_HEADER } from "./coordinator.ts";
import { systemDeps } from "./deps.ts";
import { removeMember } from "./remove-member.ts";
import { notebooks } from "./schema.ts";

/**
 * A WebSocket that is accepted and closed at once with `code`. The browser
 * sees a close event with that code, which the client reads as "stop trying"
 * (4001 sign in, 4003 no access). A refused HTTP upgrade would look like a
 * dropped connection, and the client would retry it for ever.
 */
function closedSocket(code: number, reason: string): Response {
  const [client, server] = Object.values(new WebSocketPair());
  if (client === undefined || server === undefined) {
    return new Response(null, { status: 500 });
  }
  server.accept();
  server.close(code, reason);
  return new Response(null, { status: 101, webSocket: client });
}

/**
 * Registers `GET /api/notebooks/{notebookId}/live`, the WebSocket upgrade.
 *
 * The Worker is the edge: it checks the Origin (a cookie-authenticated
 * socket is open to cross-site pages without it), resolves the session and
 * asks D1 whether this person belongs to the notebook right now. Only then
 * does it pass the connection to the notebook's object, with the person's
 * id in a header the Worker sets itself. The request it forwards carries no
 * cookie, and any `x-keel-*` header the browser sent is overwritten, so the
 * object can trust what it receives. The object checks D1 again.
 */
export function registerLive(app: OpenAPIHono<AppEnv>): void {
  app.get("/api/notebooks/:notebookId/live", async (c) => {
    if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
      return problem(
        c,
        400,
        "invalid_request",
        "This endpoint upgrades to a WebSocket.",
      );
    }
    const origin = c.req.header("origin");
    if (origin === undefined || !allowedOrigins(c).includes(origin)) {
      return problem(
        c,
        403,
        "forbidden",
        "This request did not come from the app's own origin.",
      );
    }
    const actor = await sessionActor(c);
    if (actor === undefined) {
      return closedSocket(LIVE_CLOSE.unauthenticated, "sign in");
    }
    const id = notebookIdSchema.safeParse(c.req.param("notebookId"));
    if (
      !id.success ||
      (await roleOf(drizzle(c.env.DB), id.data, actor.userId)) === undefined
    ) {
      // Not a member, and a notebook that doesn't exist, look the same.
      return closedSocket(LIVE_CLOSE.forbidden, "no access");
    }
    const headers = new Headers(c.req.raw.headers);
    headers.delete("cookie");
    headers.set(ACTOR_HEADER, actor.userId);
    headers.set(NOTEBOOK_HEADER, id.data);
    return notebookObject(c.env, id.data).fetch(
      new Request(c.req.url, { headers }),
    );
  });
}

function notebookObject(
  env: AppEnv["Bindings"],
  notebookId: string,
): ReturnType<AppEnv["Bindings"]["NOTEBOOK"]["get"]> {
  return env.NOTEBOOK.get(env.NOTEBOOK.idFromName(notebookId));
}

/**
 * Tells the notebook's object that a change committed: the fast path. Called
 * after the response is decided, through `waitUntil`, so a slow or failed
 * notification never delays or fails the write that caused it. It is not the
 * guarantee. If it is lost (the Worker dies between the commit and this
 * call), the commit's outbox row is still sent to the queue, and the queue
 * consumer tells the object (`queue.ts`), so open connections catch up.
 */
export function publishChange(
  c: Context<AppEnv>,
  which: string | (() => Promise<string | undefined>),
): void {
  if (c.env.FAULT_SKIP_LIVE_NOTIFY === "1") {
    // Test-only switch: leave delivery to the queue consumer alone.
    return;
  }
  const work = (async (): Promise<void> => {
    try {
      const notebookId = typeof which === "string" ? which : await which();
      if (notebookId === undefined) {
        return;
      }
      const row = await drizzle(c.env.DB)
        .select({ revision: notebooks.revision })
        .from(notebooks)
        .where(eq(notebooks.id, notebookId))
        .get();
      if (row !== undefined) {
        await notebookObject(c.env, notebookId).notifyChanged(
          notebookId,
          row.revision,
        );
      }
    } catch (error) {
      console.error(`[${c.get("requestId")}] live notification failed`, error);
    }
  })();
  try {
    c.executionCtx.waitUntil(work);
  } catch {
    // No execution context (a test calling the app directly): the promise runs on its own.
  }
}

/**
 * Hands the notebook's object a public note event the pipeline has applied.
 * The object keeps the newest and delivers it to every current member's
 * socket. Called by the queue consumer, which retries it when it throws.
 */
export function deliverEventToNotebook(
  env: AppEnv["Bindings"],
  event: PublicNoteEvent,
): Promise<void> {
  return notebookObject(env, event.data.notebookId).deliverEvent(event);
}

/**
 * Removes a member in order with the notebook's live delivery. When the
 * actor is the owner (the only person who may remove anyone), the
 * notebook's object runs the removal: it stops delivery, commits in D1,
 * closes the person's sockets and resumes. Anyone else gets the ordinary
 * refusal straight from the operation, without involving the object, so a
 * stranger can't make the object pause delivery.
 */
export async function removeMemberInOrder(
  c: Context<AppEnv>,
  actor: Actor,
  input: RemoveMemberInput,
): Promise<RemoveMemberOutcome> {
  const db = drizzle(c.env.DB);
  if ((await roleOf(db, input.notebookId, actor.userId)) !== "owner") {
    return removeMember(systemDeps(db), actor, input);
  }
  return notebookObject(c.env, input.notebookId).revokeMember(actor, input);
}
