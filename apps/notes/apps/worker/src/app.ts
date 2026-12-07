import { OpenAPIHono } from "@hono/zod-openapi";
import { REQUEST_ID_HEADER } from "@keel-notes/contracts/problem";
import { csrfScheme, sessionScheme } from "@keel-notes/contracts/session";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";

import type { AppEnv } from "./env.ts";
import { registerActivity } from "./modules/activity/public.ts";
import { registerAttachments } from "./modules/attachments/public.ts";
import { registerDevice } from "./modules/device/public.ts";
import { registerMcp } from "./modules/mcp/public.ts";
import { registerNotebooks } from "./modules/notebooks/public.ts";
import { registerNotes } from "./modules/notes/public.ts";
import { registerSession, sameOriginGuard } from "./modules/session/public.ts";
import { registerTokens } from "./modules/tokens/public.ts";
import { problem } from "./problem.ts";

interface ValidationResult {
  success: boolean;
  target: string;
  error?: {
    issues: readonly { path: readonly PropertyKey[]; message: string }[];
  };
}

/** A 400 problem that names the fields at fault and never echoes their values. */
function validationFailure(
  result: ValidationResult,
  c: Context<AppEnv>,
): Response | undefined {
  if (result.success) {
    return undefined;
  }
  const fields = (result.error?.issues ?? [])
    .map(
      (issue) =>
        `${issue.path.map(String).join(".") || "request"}: ${issue.message}`,
    )
    .join("; ");
  return problem(
    c,
    400,
    "invalid_request",
    `Invalid ${result.target}. ${fields}`,
  );
}

/**
 * The Worker's HTTP application. Feature routes are registered under /api;
 * anything unmatched answers with a problem body, never HTML.
 */
export function createApp(): OpenAPIHono<AppEnv> {
  const app = new OpenAPIHono<AppEnv>({
    // Every route validates path, query, headers and body with its shared
    // schema; a failure is the caller's, so it is a 400 problem.
    defaultHook: validationFailure,
  });

  app.use("*", async (c, next) => {
    c.set("requestId", crypto.randomUUID());
    await next();
    c.header(REQUEST_ID_HEADER, c.get("requestId"));
    if (new URL(c.req.url).pathname.startsWith("/api/")) {
      c.header("cache-control", "no-store");
    }
  });
  app.use("/api/*", sameOriginGuard);

  registerSession(app);
  registerDevice(app);
  registerNotes(app);
  registerAttachments(app);
  registerNotebooks(app);
  registerActivity(app);
  registerTokens(app);
  registerMcp(app);

  app.openAPIRegistry.registerComponent(
    "securitySchemes",
    "session",
    sessionScheme,
  );
  app.openAPIRegistry.registerComponent("securitySchemes", "csrf", csrfScheme);
  app.doc31("/api/openapi.json", {
    openapi: "3.1.0",
    info: {
      title: "Keel Notes API",
      version: "0.1.0",
      description:
        "Notes in notebooks you can share, with real sessions. Unsafe requests carry the session cookie, an x-csrf-token header and a same-origin Origin header; every mutation also carries an idempotency-key header.",
    },
  });

  app.notFound((c) =>
    problem(
      c,
      404,
      "route_not_found",
      `No API route matches ${c.req.method} ${new URL(c.req.url).pathname}.`,
    ),
  );

  app.onError((error, c) => {
    // Hono throws a 400 for a body that isn't JSON at all.
    if (error instanceof HTTPException && error.status === 400) {
      return problem(
        c,
        400,
        "invalid_request",
        "The request body is not valid JSON.",
      );
    }
    console.error(`[${c.get("requestId")}]`, error);
    return problem(
      c,
      500,
      "internal_error",
      "The server could not complete the request.",
    );
  });

  return app;
}
