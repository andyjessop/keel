import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import {
  ACTIVITY_LIMIT_DEFAULT,
  type ActivityKind,
  activityList,
  listActivityRoute,
} from "@keel-notes/contracts/activity";
import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";

import type { AppEnv } from "../../env.ts";
import { declaredProblem } from "../../problem.ts";
import { personalNotebookId, roleOf } from "../notebooks/public.ts";
import { requireSession, user } from "../session/public.ts";
import { activityEvents } from "./schema.ts";

/**
 * Registers `GET /api/notebooks/{notebookId}/activity`. A member reads it; a
 * person who isn't one is told the notebook doesn't exist, as for every other
 * notebook route. Your own personal notebook is yours before its first write
 * creates it, and has no activity yet.
 */
export function registerActivity(app: OpenAPIHono<AppEnv>): void {
  app.openapi(
    createRoute({
      ...listActivityRoute,
      middleware: [requireSession({ csrf: false })],
    }),
    async (c) => {
      const actor = c.get("actor");
      const { notebookId } = c.req.valid("param");
      const limit = c.req.valid("query").limit ?? ACTIVITY_LIMIT_DEFAULT;
      const db = drizzle(c.env.DB);
      const role = await roleOf(db, notebookId, actor.userId);
      if (role === undefined && notebookId !== personalNotebookId(actor)) {
        return declaredProblem(
          c,
          404,
          "not_found",
          "That notebook doesn't exist.",
        );
      }
      const rows =
        role === undefined
          ? []
          : await db
              .select({
                eventId: activityEvents.eventId,
                kind: activityEvents.kind,
                noteId: activityEvents.noteId,
                title: activityEvents.title,
                actorId: activityEvents.actorId,
                actorName: user.name,
                revision: activityEvents.revision,
                occurredAt: activityEvents.occurredAt,
              })
              .from(activityEvents)
              .leftJoin(user, eq(user.id, activityEvents.actorId))
              .where(eq(activityEvents.notebookId, notebookId))
              .orderBy(desc(activityEvents.revision))
              .limit(limit);
      return c.json(
        activityList.parse({
          notebookId,
          items: rows.map((row) => ({
            eventId: row.eventId,
            kind: row.kind as ActivityKind,
            noteId: row.noteId,
            title: row.title,
            actor: {
              userId: row.actorId,
              name: row.actorName ?? "Someone",
            },
            notebookRevision: row.revision,
            occurredAt: new Date(row.occurredAt).toISOString(),
          })),
        }),
        200,
      );
    },
  );
}
