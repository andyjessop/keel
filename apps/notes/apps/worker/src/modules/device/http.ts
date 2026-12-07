import { createRoute, type OpenAPIHono, z } from "@hono/zod-openapi";
import {
  approveDeviceRoute,
  checkDeviceCodeRoute,
  denyDeviceRoute,
  deviceAuthorisation,
  deviceRequest,
  deviceToken,
  pollDeviceTokenRoute,
  requestDeviceCodeRoute,
} from "@keel-notes/contracts/device";
import { APIError } from "better-auth/api";
import type { Context } from "hono";

import type { AppEnv } from "../../env.ts";
import { declaredProblem } from "../../problem.ts";
import { authFor, requireSession } from "../session/public.ts";

const GRANT_TYPE = "urn:ietf:params:oauth:grant-type:device_code";

// What Better Auth hands back, checked before it is used.
const oauthRefusal = z.object({ error: z.string() });
const codes = z.object({
  device_code: z.string(),
  user_code: z.string(),
  verification_uri: z.string(),
  verification_uri_complete: z.string(),
  expires_in: z.number(),
  interval: z.number(),
});
const lookedUp = z.object({
  status: z.enum(["pending", "approved", "denied"]),
  /** Told only to the person who looked the code up first. */
  client_id: z.string().optional(),
});

/** What a program is told while it waits, or when it never will be let in. */
const POLL_DETAILS: Record<string, string> = {
  authorization_pending: "Nobody has approved this code yet.",
  slow_down: "Wait longer between polls.",
  expired_token: "The code has expired. Start signing in again.",
  access_denied: "The sign-in was denied.",
  invalid_grant: "That device code isn't waiting for a token.",
  invalid_client: "This program may not sign in this way.",
};

/** The OAuth error name of a refusal Better Auth threw, if it is one. */
function refusalName(error: unknown): string | undefined {
  return error instanceof APIError
    ? oauthRefusal.safeParse(error.body).data?.error
    : undefined;
}

function refuseProgram(c: Context<AppEnv>, error: unknown): never {
  const name = refusalName(error);
  const detail = name === undefined ? undefined : POLL_DETAILS[name];
  if (name === undefined || detail === undefined) {
    throw error;
  }
  return declaredProblem(c, 400, name, detail);
}

/** Why a person's step with a code was refused. */
type Refusal = "not_found" | "expired_token" | "code_already_used";

const REFUSALS = {
  not_found: [
    404,
    "That code isn't waiting for approval. Check it against your terminal.",
  ],
  expired_token: [400, "That code has expired. Start signing in again."],
  code_already_used: [
    409,
    "That code has already been answered. Start signing in again.",
  ],
} as const;

function refusePerson(c: Context<AppEnv>, code: Refusal): never {
  const [status, detail] = REFUSALS[code];
  return declaredProblem(c, status, code, detail);
}

type LookUp =
  | { ok: true; clientId: string; status: z.infer<typeof lookedUp>["status"] }
  | { ok: false; refusal: Refusal };

/**
 * Finds a code for the signed-in person. The first person to look a code up
 * claims it, and to everyone else it is then as if it didn't exist.
 */
async function lookUp(c: Context<AppEnv>, userCode: string): Promise<LookUp> {
  let found: z.infer<typeof lookedUp>;
  try {
    found = lookedUp.parse(
      await authFor(c).api.deviceVerify({
        query: { user_code: userCode },
        headers: c.req.raw.headers,
      }),
    );
  } catch (error) {
    const name = refusalName(error);
    if (name === "expired_token") {
      return { ok: false, refusal: name };
    }
    if (name === "invalid_request") {
      return { ok: false, refusal: "not_found" };
    }
    throw error;
  }
  return found.client_id === undefined
    ? { ok: false, refusal: "not_found" }
    : { ok: true, clientId: found.client_id, status: found.status };
}

/**
 * Approves or denies, and returns why not when it can't. Repeating the same
 * answer succeeds, so a retry after a lost reply is safe.
 */
async function decide(
  c: Context<AppEnv>,
  userCode: string,
  decision: "approved" | "denied",
): Promise<Refusal | undefined> {
  const found = await lookUp(c, userCode);
  if (!found.ok) {
    return found.refusal;
  }
  if (found.status === decision) {
    return undefined;
  }
  if (found.status !== "pending") {
    return "code_already_used";
  }
  const call = { body: { userCode }, headers: c.req.raw.headers };
  if (decision === "approved") {
    await authFor(c).api.deviceApprove(call);
  } else {
    await authFor(c).api.deviceDeny(call);
  }
  return undefined;
}

/**
 * Registers `/api/session/device`: the two requests a command line makes to
 * sign in, and the three a signed-in person makes at `/device`. Better Auth
 * owns the codes; these routes are the only door to them.
 */
export function registerDevice(app: OpenAPIHono<AppEnv>): void {
  const person = [requireSession({ csrf: true })];

  app.openapi(createRoute(requestDeviceCodeRoute), async (c) => {
    try {
      const issued = codes.parse(
        await authFor(c).api.deviceCode({
          body: { client_id: c.req.valid("json").clientId },
        }),
      );
      return c.json(
        deviceAuthorisation.parse({
          deviceCode: issued.device_code,
          userCode: issued.user_code,
          verificationUri: issued.verification_uri,
          verificationUriComplete: issued.verification_uri_complete,
          expiresIn: issued.expires_in,
          interval: issued.interval,
        }),
        200,
      );
    } catch (error) {
      return refuseProgram(c, error);
    }
  });

  app.openapi(createRoute(pollDeviceTokenRoute), async (c) => {
    const { clientId, deviceCode } = c.req.valid("json");
    try {
      const granted = await authFor(c).api.deviceToken({
        body: {
          grant_type: GRANT_TYPE,
          device_code: deviceCode,
          client_id: clientId,
        },
        headers: c.req.raw.headers,
      });
      return c.json(deviceToken.parse({ token: granted.access_token }), 200);
    } catch (error) {
      return refuseProgram(c, error);
    }
  });

  app.openapi(
    createRoute({ ...checkDeviceCodeRoute, middleware: person }),
    async (c) => {
      const { userCode } = c.req.valid("json");
      const found = await lookUp(c, userCode);
      if (!found.ok) {
        return refusePerson(c, found.refusal);
      }
      return found.status === "pending"
        ? c.json(
            deviceRequest.parse({ userCode, clientId: found.clientId }),
            200,
          )
        : refusePerson(c, "code_already_used");
    },
  );

  app.openapi(
    createRoute({ ...approveDeviceRoute, middleware: person }),
    async (c) => {
      const refusal = await decide(c, c.req.valid("json").userCode, "approved");
      return refusal ? refusePerson(c, refusal) : c.body(null, 204);
    },
  );

  app.openapi(
    createRoute({ ...denyDeviceRoute, middleware: person }),
    async (c) => {
      const refusal = await decide(c, c.req.valid("json").userCode, "denied");
      return refusal ? refusePerson(c, refusal) : c.body(null, 204);
    },
  );
}
