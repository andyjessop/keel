import {
  PROBLEM_CONTENT_TYPE,
  type Problem,
  REQUEST_ID_HEADER,
} from "@keel-starter/contracts/problem";
import type { Context } from "hono";

import type { AppEnv } from "./env.ts";

const TITLES: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  409: "Conflict",
  413: "Content Too Large",
  422: "Unprocessable Content",
  500: "Internal Server Error",
};

export type ProblemStatus = 400 | 401 | 403 | 404 | 405 | 409 | 413 | 422 | 500;

/**
 * An RFC 9457 response. `code` is public and stable; `detail` is a sentence
 * for people and never carries internals. The request id lets someone quote
 * the failure and lets us find it in the logs.
 */
export function problem(
  c: Context<AppEnv>,
  status: ProblemStatus,
  code: string,
  detail: string,
): Response {
  const requestId = c.get("requestId") ?? crypto.randomUUID();
  const body: Problem = {
    type: "about:blank",
    title: TITLES[status] ?? "Error",
    status,
    code,
    detail,
    requestId,
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "cache-control": "no-store",
      "content-type": PROBLEM_CONTENT_TYPE,
      [REQUEST_ID_HEADER]: requestId,
    },
  });
}

/**
 * The same problem, typed for a route handler. Hono types a handler's return
 * from the responses its route declares, but the body is built at run time,
 * so TypeScript can't see that it matches. This is the one place that says
 * so. The tests and the OpenAPI document are what hold the match in place.
 */
export function declaredProblem(
  c: Context<AppEnv>,
  status: ProblemStatus,
  code: string,
  detail: string,
): never {
  return problem(c, status, code, detail) as never;
}
