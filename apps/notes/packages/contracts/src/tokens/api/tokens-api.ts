import { z } from "zod";
import { commandHeaders, IDEMPOTENCY_HEADER } from "../../notes/public.ts";
import {
  commonProblems,
  failure,
  problemOf,
  success,
} from "../../problem/public.ts";
import {
  type SecurityRequirements,
  securityRequirements,
  problems as sessionProblems,
} from "../../session/public.ts";
import {
  accessTokenList,
  createdAccessToken,
  revocation,
  tokenId,
} from "../model.ts";
import {
  type CreateTokenInput,
  createTokenInput,
  type RevokeTokenInput,
  revokeTokenInput,
  tokenRefusalCode,
} from "../operations.ts";

export const problems = {
  400: commonProblems[400],
  401: sessionProblems[401],
  403: sessionProblems[403],
  404: problemOf(404, z.literal("not_found")),
  409: problemOf(
    409,
    tokenRefusalCode.extract(["command_id_reused", "too_many_tokens"]),
  ),
  500: commonProblems[500],
} as const;

const common = {
  400: failure("Malformed request", problems[400]),
  401: failure("Sign-in required", problems[401]),
  500: failure("Unexpected failure", problems[500]),
};
const unsafe = {
  403: failure("Missing or wrong CSRF proof, or another origin", problems[403]),
};

const cookieOnly: SecurityRequirements = securityRequirements.cookieOnly;
const sessionAndCsrf: SecurityRequirements = securityRequirements.cookieAndCsrf;

export const tokenPath = z.strictObject({ tokenId });
export const createTokenBody = createTokenInput.pick({
  name: true,
  scopes: true,
  expiresInDays: true,
});

export const listTokensRoute = {
  method: "get",
  path: "/api/access-tokens",
  operationId: "access_tokens_list",
  security: cookieOnly,
  responses: {
    200: success(
      "Your tokens that are not revoked, newest first. Never the secret.",
      accessTokenList,
    ),
    ...common,
  },
} as const;

export const createTokenRoute = {
  method: "post",
  path: "/api/access-tokens",
  operationId: "access_tokens_create",
  security: sessionAndCsrf,
  request: {
    headers: commandHeaders,
    body: {
      required: true,
      content: { "application/json": { schema: createTokenBody } },
    },
  },
  responses: {
    201: success(
      "The new token, with its secret. This is the only time the secret is returned.",
      createdAccessToken,
    ),
    ...common,
    ...unsafe,
    409: failure(
      "The command id was already used, so the secret can't be shown again, or you hold the most tokens allowed",
      problems[409],
    ),
  },
} as const;

export const revokeTokenRoute = {
  method: "post",
  path: "/api/access-tokens/{tokenId}/revoke",
  operationId: "access_tokens_revoke",
  security: sessionAndCsrf,
  request: {
    params: tokenPath,
    headers: commandHeaders,
  },
  responses: {
    200: success(
      "Revoked. The token stops working on its next use. Revoking it again returns the same time.",
      revocation,
    ),
    ...common,
    ...unsafe,
    404: failure(
      "No such token, or concealed because it is not yours",
      problems[404],
    ),
  },
} as const;

type Headers = z.infer<typeof commandHeaders>;

export function createTokenFromHttp(
  headers: Headers,
  body: z.infer<typeof createTokenBody>,
): CreateTokenInput {
  return createTokenInput.parse({
    commandId: headers[IDEMPOTENCY_HEADER],
    ...body,
  });
}

export function revokeTokenFromHttp(
  path: z.infer<typeof tokenPath>,
  headers: Headers,
): RevokeTokenInput {
  return revokeTokenInput.parse({
    tokenId: path.tokenId,
    commandId: headers[IDEMPOTENCY_HEADER],
  });
}
