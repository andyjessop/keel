import { createRoute, type OpenAPIHono } from "@hono/zod-openapi";
import {
  accessTokenList,
  createdAccessToken,
  createTokenFromHttp,
  createTokenOutcome,
  createTokenRoute,
  listTokensRoute,
  revocation,
  revokeTokenFromHttp,
  revokeTokenOutcome,
  revokeTokenRoute,
} from "@keel-notes/contracts/tokens";
import { drizzle } from "drizzle-orm/d1";
import type { Context } from "hono";

import type { AppEnv } from "../../env.ts";
import { declaredProblem } from "../../problem.ts";
import { requireSession } from "../session/public.ts";
import { createToken } from "./create-token.ts";
import { systemDeps, type TokensDeps } from "./deps.ts";
import { listTokens } from "./list-tokens.ts";
import { revokeToken } from "./revoke-token.ts";

const deps = (c: Context<AppEnv>): TokensDeps => systemDeps(drizzle(c.env.DB));

/**
 * Registers the token routes. They are for a signed-in person, so an access
 * token can't create or revoke tokens. A session is what they accept, and that
 * is the browser's cookie or the bearer token of a command line the person
 * approved, which is a session of theirs with the same powers.
 */
export function registerTokens(app: OpenAPIHono<AppEnv>): void {
  app.openapi(
    createRoute({
      ...listTokensRoute,
      middleware: [requireSession({ csrf: false })],
    }),
    async (c) => {
      const outcome = await listTokens(deps(c), c.get("actor"));
      return c.json(accessTokenList.parse(outcome.tokens), 200);
    },
  );

  app.openapi(
    createRoute({
      ...createTokenRoute,
      middleware: [requireSession({ csrf: true })],
    }),
    async (c) => {
      const outcome = createTokenOutcome.parse(
        await createToken(
          deps(c),
          c.get("actor"),
          createTokenFromHttp(c.req.valid("header"), c.req.valid("json")),
        ),
      );
      if (outcome.ok) {
        return c.json(createdAccessToken.parse(outcome.token), 201);
      }
      return outcome.refusal.code === "too_many_tokens"
        ? declaredProblem(
            c,
            409,
            "too_many_tokens",
            "You already hold the most tokens allowed. Revoke one first.",
          )
        : declaredProblem(
            c,
            409,
            "command_id_reused",
            "That token was already created, and its secret can't be shown again. Revoke it and create another.",
          );
    },
  );

  app.openapi(
    createRoute({
      ...revokeTokenRoute,
      middleware: [requireSession({ csrf: true })],
    }),
    async (c) => {
      const outcome = revokeTokenOutcome.parse(
        await revokeToken(
          deps(c),
          c.get("actor"),
          revokeTokenFromHttp(c.req.valid("param"), c.req.valid("header")),
        ),
      );
      return outcome.ok
        ? c.json(revocation.parse(outcome.revocation), 200)
        : declaredProblem(c, 404, "not_found", "That token doesn't exist.");
    },
  );
}
