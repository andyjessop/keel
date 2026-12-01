import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import {
  addMemberFromHttp,
  addMemberOutcome,
  addMemberRoute,
  listMembersOutcome,
  listMembersRoute,
  listNotebooksOutcome,
  listNotebooksRoute,
  memberList,
  membershipReceipt,
  notebookList,
  removeMemberFromHttp,
  removeMemberOutcome,
  removeMemberRoute,
} from "@keel-notes/contracts/notebooks";
import { drizzle } from "drizzle-orm/d1";
import type { Context } from "hono";

import type { AppEnv } from "../../env.ts";
import { declaredProblem } from "../../problem.ts";
import { requireSession } from "../session/public.ts";
import { addMember } from "./add-member.ts";
import { type NotebooksDeps, systemDeps } from "./deps.ts";
import { listMembers } from "./list-members.ts";
import { listNotebooks } from "./list-notebooks.ts";
import { publishChange, registerLive, removeMemberInOrder } from "./live.ts";

const deps = (c: Context<AppEnv>): NotebooksDeps =>
  systemDeps(drizzle(c.env.DB));

/**
 * Maps a domain refusal to its public problem. A notebook the caller does
 * not belong to is `not_found`, exactly like one that does not exist.
 */
function refusal(c: Context<AppEnv>, code: string): never {
  switch (code) {
    case "forbidden":
      return declaredProblem(
        c,
        403,
        "forbidden",
        "Only the notebook's owner can change who belongs to it.",
      );
    case "not_a_user":
      return declaredProblem(
        c,
        404,
        "not_a_user",
        "No account uses that email address.",
      );
    case "already_member":
      return declaredProblem(
        c,
        409,
        code,
        "That person already belongs to this notebook.",
      );
    case "revision_conflict":
      return declaredProblem(
        c,
        409,
        code,
        "The member list has changed since you loaded it. Reload it and try again.",
      );
    case "cannot_remove_owner":
      return declaredProblem(
        c,
        409,
        code,
        "The owner can't be removed from their own notebook.",
      );
    case "command_id_reused":
      return declaredProblem(
        c,
        409,
        code,
        "That idempotency key was already used for a different request.",
      );
    default:
      return declaredProblem(
        c,
        404,
        "not_found",
        "That notebook doesn't exist.",
      );
  }
}

/** Registers the notebook and membership routes, as `registerNotes` does for notes. */
export function registerNotebooks(app: OpenAPIHono<AppEnv>): void {
  const read = [requireSession({ csrf: false })];
  const write = [requireSession({ csrf: true })];

  registerLive(app);

  app.openapi(
    createRoute({ ...listNotebooksRoute, middleware: read }),
    async (c) => {
      const outcome = listNotebooksOutcome.parse(
        await listNotebooks(deps(c), c.get("actor"), {}),
      );
      return c.json(notebookList.parse(outcome.notebooks), 200);
    },
  );

  app.openapi(
    createRoute({ ...listMembersRoute, middleware: read }),
    async (c) => {
      const outcome = listMembersOutcome.parse(
        await listMembers(deps(c), c.get("actor"), c.req.valid("param")),
      );
      return outcome.ok
        ? c.json(memberList.parse(outcome.members), 200)
        : refusal(c, outcome.refusal.code);
    },
  );

  app.openapi(
    createRoute({ ...addMemberRoute, middleware: write }),
    async (c) => {
      const outcome = addMemberOutcome.parse(
        await addMember(
          deps(c),
          c.get("actor"),
          addMemberFromHttp(
            c.req.valid("param"),
            c.req.valid("header"),
            c.req.valid("json"),
          ),
        ),
      );
      if (!outcome.ok) {
        return refusal(c, outcome.refusal.code);
      }
      publishChange(c, c.req.valid("param").notebookId);
      return c.json(membershipReceipt.parse(outcome.receipt), 200);
    },
  );

  app.openapi(
    createRoute({ ...removeMemberRoute, middleware: write }),
    async (c) => {
      const outcome = removeMemberOutcome.parse(
        await removeMemberInOrder(
          c,
          c.get("actor"),
          removeMemberFromHttp(
            c.req.valid("param"),
            c.req.valid("header"),
            c.req.valid("json"),
          ),
        ),
      );
      return outcome.ok
        ? c.json(membershipReceipt.parse(outcome.receipt), 200)
        : refusal(c, outcome.refusal.code);
    },
  );
}
