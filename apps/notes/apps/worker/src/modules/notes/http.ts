import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import {
  archiveFromHttp,
  archiveNoteRoute,
  createFromHttp,
  createNotebookNoteRoute,
  createNoteRoute,
  createOutcome,
  createReceipt,
  getNoteRoute,
  listFromHttp,
  listNotebookNotesRoute,
  listNotesRoute,
  listOutcome,
  notePage,
  readOutcome,
  receipt,
  renameFromHttp,
  renameNoteRoute,
  renameOutcome,
  snapshot,
} from "@keel-notes/contracts/notes";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Context } from "hono";

import type { AppEnv } from "../../env.ts";
import { declaredProblem } from "../../problem.ts";
import { dispatchAfterCommit } from "../events/public.ts";
import { personalNotebookId, publishChange } from "../notebooks/public.ts";
import { requireSession } from "../session/public.ts";
import { archiveNote } from "./archive-note.ts";
import { createNote } from "./create-note.ts";
import { type NotesDeps, systemDeps } from "./deps.ts";
import { getNote } from "./get-note.ts";
import { listNotes } from "./list-notes.ts";
import { renameNote } from "./rename-note.ts";
import { notes } from "./schema.ts";

const deps = (c: Context<AppEnv>): NotesDeps => systemDeps(drizzle(c.env.DB));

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
 */
function announce(
  c: Context<AppEnv>,
  which: Parameters<typeof publishChange>[1],
): void {
  publishChange(c, which);
  dispatchAfterCommit(c);
}

/** A note's change is a change to its notebook. The notebook is looked up after the response is decided. */
function publishNoteChange(c: Context<AppEnv>, noteId: string): void {
  announce(c, async () => {
    const row = await drizzle(c.env.DB)
      .select({ notebookId: notes.notebookId })
      .from(notes)
      .where(eq(notes.id, noteId))
      .get();
    return row?.notebookId;
  });
}

/**
 * Maps a domain refusal to its public problem. `forbidden` would reveal that
 * a note exists, so it is reported as `not_found` like a missing note.
 */
function refusal(
  c: Context<AppEnv>,
  code: string,
  subject: "note" | "notebook" = "note",
): never {
  switch (code) {
    case "revision_conflict":
      return declaredProblem(
        c,
        409,
        code,
        "The note has changed since you loaded it. Reload it and try again.",
      );
    case "note_archived":
      return declaredProblem(
        c,
        409,
        code,
        "An archived note can't be changed.",
      );
    case "command_id_reused":
      return declaredProblem(
        c,
        409,
        code,
        "That idempotency key was already used for a different request.",
      );
    case "invalid_cursor":
      return declaredProblem(c, 400, code, "That page cursor is not valid.");
    default:
      return declaredProblem(
        c,
        404,
        "not_found",
        `That ${subject} doesn't exist.`,
      );
  }
}

/**
 * Registers the note routes. Each handler takes the actor the session
 * middleware resolved, builds the command from the already validated path,
 * headers and body, calls one operation, then validates what it returns
 * before turning it into a response.
 */
export function registerNotes(app: OpenAPIHono<AppEnv>): void {
  const read = [requireSession({ csrf: false })];
  const write = [requireSession({ csrf: true })];

  app.openapi(
    createRoute({ ...listNotesRoute, middleware: read }),
    async (c) => {
      const outcome = listOutcome.parse(
        await listNotes(
          deps(c),
          c.get("actor"),
          listFromHttp(c.req.valid("query")),
        ),
      );
      return outcome.ok
        ? c.json(notePage.parse(outcome.page), 200)
        : refusal(c, outcome.refusal.code);
    },
  );

  app.openapi(
    createRoute({ ...listNotebookNotesRoute, middleware: read }),
    async (c) => {
      const outcome = listOutcome.parse(
        await listNotes(
          deps(c),
          c.get("actor"),
          listFromHttp(c.req.valid("query"), c.req.valid("param")),
        ),
      );
      return outcome.ok
        ? c.json(notePage.parse(outcome.page), 200)
        : refusal(c, outcome.refusal.code, "notebook");
    },
  );

  app.openapi(
    createRoute({ ...createNoteRoute, middleware: write }),
    async (c) => {
      const outcome = createOutcome.parse(
        await createNote(
          deps(c),
          c.get("actor"),
          createFromHttp(c.req.valid("header"), c.req.valid("json")),
        ),
      );
      if (!outcome.ok) {
        return refusal(c, outcome.refusal.code);
      }
      announce(c, personalNotebookId(c.get("actor")));
      return c.json(createReceipt.parse(outcome.receipt), 201);
    },
  );

  app.openapi(
    createRoute({ ...createNotebookNoteRoute, middleware: write }),
    async (c) => {
      const outcome = createOutcome.parse(
        await createNote(
          deps(c),
          c.get("actor"),
          createFromHttp(
            c.req.valid("header"),
            c.req.valid("json"),
            c.req.valid("param"),
          ),
        ),
      );
      if (!outcome.ok) {
        return refusal(c, outcome.refusal.code, "notebook");
      }
      announce(c, c.req.valid("param").notebookId);
      return c.json(createReceipt.parse(outcome.receipt), 201);
    },
  );

  app.openapi(createRoute({ ...getNoteRoute, middleware: read }), async (c) => {
    const outcome = readOutcome.parse(
      await getNote(deps(c), c.get("actor"), c.req.valid("param")),
    );
    return outcome.ok
      ? c.json(snapshot.parse(outcome.snapshot), 200)
      : refusal(c, outcome.refusal.code);
  });

  app.openapi(
    createRoute({ ...renameNoteRoute, middleware: write }),
    async (c) => {
      const outcome = renameOutcome.parse(
        await renameNote(
          deps(c),
          c.get("actor"),
          renameFromHttp(
            c.req.valid("param"),
            c.req.valid("header"),
            c.req.valid("json"),
          ),
        ),
      );
      if (!outcome.ok) {
        return refusal(c, outcome.refusal.code);
      }
      publishNoteChange(c, c.req.valid("param").noteId);
      return c.json(receipt.parse(outcome.receipt), 200);
    },
  );

  app.openapi(
    createRoute({ ...archiveNoteRoute, middleware: write }),
    async (c) => {
      const outcome = renameOutcome.parse(
        await archiveNote(
          deps(c),
          c.get("actor"),
          archiveFromHttp(
            c.req.valid("param"),
            c.req.valid("header"),
            c.req.valid("json"),
          ),
        ),
      );
      if (!outcome.ok) {
        return refusal(c, outcome.refusal.code);
      }
      publishNoteChange(c, c.req.valid("param").noteId);
      return c.json(receipt.parse(outcome.receipt), 200);
    },
  );
}
