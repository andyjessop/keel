import { z } from "zod";
import {
  commonProblems,
  failure,
  problemOf,
  success,
} from "../../problem/public.ts";
import { csrfToken, session, signInInput, signUpInput } from "../model.ts";

/** The session cookie. HttpOnly, so scripts never see it. */
export const SESSION_COOKIE = "keel_notes_session";
export const CSRF_HEADER = "x-csrf-token";

export const sessionScheme = {
  type: "apiKey",
  in: "cookie",
  name: SESSION_COOKIE,
  description: "The HttpOnly session cookie set by sign-in or sign-up.",
} as const;
export const csrfScheme = {
  type: "apiKey",
  in: "header",
  name: CSRF_HEADER,
  description:
    "The csrfToken from the public session. Required with the cookie on every unsafe request.",
} as const;

/** Headers every signed-in unsafe request carries. */
export const csrfHeaders = z.object({ [CSRF_HEADER]: csrfToken });

/** Which security schemes a route needs, by name. Mutable so OpenAPI tooling accepts it. */
export type SecurityRequirements = Record<string, string[]>[];
const cookieOnly: SecurityRequirements = [{ session: [] }];
const cookieAndCsrf: SecurityRequirements = [{ session: [], csrf: [] }];

export const invalidCredentials = problemOf(
  401,
  z.literal("invalid_credentials"),
);

export const problems = {
  ...commonProblems,
  401: problemOf(401, z.literal("unauthenticated")),
  403: problemOf(403, z.enum(["forbidden", "csrf_invalid"])),
  409: problemOf(409, z.literal("email_taken")),
} as const;

export const securityRequirements: {
  cookieOnly: SecurityRequirements;
  cookieAndCsrf: SecurityRequirements;
} = { cookieOnly, cookieAndCsrf };

const common = {
  400: failure("Malformed request", problems[400]),
  500: failure("Unexpected failure", problems[500]),
};

export const getSessionRoute = {
  method: "get",
  path: "/api/session",
  operationId: "session_get",
  security: cookieOnly,
  responses: {
    200: success("The signed-in person and their CSRF token", session),
    401: failure("Not signed in", problems[401]),
    ...common,
  },
} as const;

export const signInRoute = {
  method: "post",
  path: "/api/session",
  operationId: "session_sign_in",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: signInInput } },
    },
  },
  responses: {
    200: success(
      "Signed in. The session cookie is set on this response.",
      session,
    ),
    401: failure("The email and password don't match", invalidCredentials),
    403: failure("The request did not come from this app", problems[403]),
    ...common,
  },
} as const;

export const signUpRoute = {
  method: "post",
  path: "/api/session/sign-up",
  operationId: "session_sign_up",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: signUpInput } },
    },
  },
  responses: {
    201: success("Account created and signed in", session),
    403: failure("The request did not come from this app", problems[403]),
    409: failure("That email already has an account", problems[409]),
    ...common,
  },
} as const;

export const signOutRoute = {
  method: "delete",
  path: "/api/session",
  operationId: "session_sign_out",
  security: cookieAndCsrf,
  request: { headers: csrfHeaders },
  responses: {
    204: { description: "Signed out. The session cookie is cleared." },
    401: failure("Not signed in", problems[401]),
    403: failure(
      "Missing or wrong CSRF proof, or another origin",
      problems[403],
    ),
    ...common,
  },
} as const;
