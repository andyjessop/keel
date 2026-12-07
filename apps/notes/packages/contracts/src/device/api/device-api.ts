import { z } from "zod";
import {
  commonProblems,
  failure,
  problemOf,
  success,
} from "../../problem/public.ts";
import {
  csrfHeaders,
  type SecurityRequirements,
  securityRequirements,
  problems as sessionProblems,
} from "../../session/public.ts";
import {
  deviceAuthorisation,
  deviceCodeInput,
  deviceRequest,
  deviceToken,
  deviceTokenInput,
  userCodeInput,
} from "../model.ts";

export const problems = {
  /** What a program's request for a code, or its poll, can be told. */
  poll: problemOf(
    400,
    z.enum([
      "invalid_request",
      "invalid_client",
      "invalid_grant",
      "authorization_pending",
      "slow_down",
      "expired_token",
      "access_denied",
    ]),
  ),
  /** What a person's decision about a code can be told. */
  decision: problemOf(400, z.enum(["invalid_request", "expired_token"])),
  401: sessionProblems[401],
  403: sessionProblems[403],
  404: problemOf(404, z.literal("not_found")),
  409: problemOf(409, z.literal("code_already_used")),
  500: commonProblems[500],
} as const;

const cookieAndCsrf: SecurityRequirements = securityRequirements.cookieAndCsrf;
const foreign = failure("The request came from another origin", problems[403]);
const unexpected = failure("Unexpected failure", problems[500]);

// biome-ignore lint/nursery/useExplicitType: the inferred type carries the schemas into the OpenAPI document.
const decisionFailures = {
  400: failure("Malformed request, or an expired code", problems.decision),
  401: failure("Not signed in", problems[401]),
  403: failure("Missing or wrong CSRF proof, or another origin", problems[403]),
  404: failure("No such code, or it belongs to someone else", problems[404]),
  409: failure("The code has already been decided", problems[409]),
  500: unexpected,
};

// biome-ignore lint/nursery/useExplicitType: the inferred type carries the schemas into the OpenAPI document.
const decisionRequest = {
  headers: csrfHeaders,
  body: {
    required: true,
    content: { "application/json": { schema: userCodeInput } },
  },
};

/** A program asks for a pair of codes. No session: it has none yet. */
export const requestDeviceCodeRoute = {
  method: "post",
  path: "/api/session/device/code",
  operationId: "device_code",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: deviceCodeInput } },
    },
  },
  responses: {
    200: success("The codes, and where a person approves", deviceAuthorisation),
    400: failure("Malformed request, or an unknown program", problems.poll),
    403: foreign,
    500: unexpected,
  },
} as const;

/** The program polls until a person has decided. */
export const pollDeviceTokenRoute = {
  method: "post",
  path: "/api/session/device/token",
  operationId: "device_token",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: deviceTokenInput } },
    },
  },
  responses: {
    200: success("Approved. The token is given once.", deviceToken),
    400: failure("Not approved yet, or never will be", problems.poll),
    403: foreign,
    500: unexpected,
  },
} as const;

/** A signed-in person looks a code up before deciding. It becomes theirs. */
export const checkDeviceCodeRoute = {
  method: "post",
  path: "/api/session/device/check",
  operationId: "device_check",
  security: cookieAndCsrf,
  request: decisionRequest,
  responses: {
    200: success("A code waiting for your decision", deviceRequest),
    ...decisionFailures,
  },
} as const;

export const approveDeviceRoute = {
  method: "post",
  path: "/api/session/device/approve",
  operationId: "device_approve",
  security: cookieAndCsrf,
  request: decisionRequest,
  responses: {
    204: { description: "Approved. A repeat answers the same." },
    ...decisionFailures,
  },
} as const;

export const denyDeviceRoute = {
  method: "post",
  path: "/api/session/device/deny",
  operationId: "device_deny",
  security: cookieAndCsrf,
  request: decisionRequest,
  responses: {
    204: { description: "Denied. A repeat answers the same." },
    ...decisionFailures,
  },
} as const;
