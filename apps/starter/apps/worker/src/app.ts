import {
  PROBLEM_CONTENT_TYPE,
  type Problem,
} from "@keel-starter/contracts/problem";
import { Hono } from "hono";

/** Builds an RFC 9457 response. `code` is public: clients may branch on it. */
function problemResponse(
  status: 404 | 500,
  code: string,
  title: string,
  detail: string,
): Response {
  const body: Problem = { type: "about:blank", title, status, code, detail };
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "cache-control": "no-store",
      "content-type": PROBLEM_CONTENT_TYPE,
    },
  });
}

/**
 * The Worker's HTTP application. Feature routes are registered under /api;
 * anything unmatched answers with a problem body, never HTML.
 */
export function createApp(): Hono {
  const app = new Hono();

  app.notFound((c) =>
    problemResponse(
      404,
      "route_not_found",
      "Not Found",
      `No API route matches ${c.req.method} ${new URL(c.req.url).pathname}.`,
    ),
  );

  app.onError((error) => {
    console.error(error);
    return problemResponse(
      500,
      "internal_error",
      "Internal Server Error",
      "The server could not complete the request.",
    );
  });

  return app;
}
