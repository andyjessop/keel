import { drizzle } from "drizzle-orm/d1";
import type { Context, MiddlewareHandler, Next } from "hono";

import type { AppEnv } from "../../env.ts";
import { problem } from "../../problem.ts";
import { type Auth, createAuth } from "./auth.ts";
import { csrfTokenFor, isValidCsrfToken } from "./csrf.ts";
import { allowedOrigins } from "./origin.ts";
import type { Actor } from "./public.ts";

const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/**
 * Paths whose unsafe requests may omit Origin. Sign-in, sign-up and the two
 * requests a command line makes to sign in have no session yet, so there is no
 * CSRF token to send. The MCP endpoint is called by programs, not by browsers,
 * and it is authenticated by a bearer token that a forged cross-site request
 * can't carry, so it has nothing to forge. A request to any of them that does
 * name an Origin must name an allowed one.
 */
const PUBLIC_UNSAFE = new Set([
  "/api/session",
  "/api/session/sign-up",
  "/api/session/device/code",
  "/api/session/device/token",
  "/api/mcp",
]);

/** Better Auth for this request. */
export function authFor(c: Context<AppEnv>): Auth {
  return createAuth({
    db: drizzle(c.env.DB),
    secret: c.env.BETTER_AUTH_SECRET,
    origin: new URL(c.req.url).origin,
    trustedOrigins: allowedOrigins(c),
  });
}

/**
 * Same-origin check for every unsafe method. A browser always sends Origin
 * on a POST or DELETE, so a missing or foreign Origin is refused. The paths in
 * `PUBLIC_UNSAFE` may omit it (a command-line client has none) but a foreign
 * one is still refused.
 */
export const sameOriginGuard: MiddlewareHandler<AppEnv> = async (
  c: Context<AppEnv>,
  next: Next,
): Promise<Response | undefined> => {
  if (!UNSAFE.has(c.req.method)) {
    await next();
    return undefined;
  }
  const origin = c.req.header("origin");
  const isPublic = PUBLIC_UNSAFE.has(new URL(c.req.url).pathname);
  if (origin === undefined ? !isPublic : !allowedOrigins(c).includes(origin)) {
    return problem(
      c,
      403,
      "forbidden",
      "This request did not come from the app's own origin.",
    );
  }
  await next();
  return undefined;
};

/**
 * The signed-in person for this request, or undefined. Unlike `requireSession`
 * it answers nothing itself, so a caller that can't use a JSON 401 (a
 * WebSocket upgrade, which must end with a close code the client understands)
 * decides how to refuse.
 */
export async function sessionActor(
  c: Context<AppEnv>,
): Promise<Actor | undefined> {
  const current = await authFor(c).api.getSession({
    headers: c.req.raw.headers,
  });
  return current
    ? { userId: current.user.id, name: current.user.name }
    : undefined;
}

/**
 * Resolves the signed-in person from the session cookie. With `csrf: true`
 * it also requires the `x-csrf-token` header to match the token derived from
 * the session. Runs before validation, so an unauthenticated caller learns
 * nothing about a route's input rules.
 */
export function requireSession(options: {
  csrf: boolean;
}): MiddlewareHandler<AppEnv> {
  return async (
    c: Context<AppEnv>,
    next: Next,
  ): Promise<Response | undefined> => {
    const current = await authFor(c).api.getSession({
      headers: c.req.raw.headers,
    });
    if (!current) {
      return problem(c, 401, "unauthenticated", "Sign in to continue.");
    }
    const secret = c.env.CSRF_SECRET;
    if (
      options.csrf &&
      !(await isValidCsrfToken(
        secret,
        current.session.token,
        c.req.header("x-csrf-token"),
      ))
    ) {
      return problem(
        c,
        403,
        "csrf_invalid",
        "The CSRF token is missing or does not belong to this session. Reload the session and try again.",
      );
    }
    c.set("actor", { userId: current.user.id, name: current.user.name });
    c.set("csrfToken", await csrfTokenFor(secret, current.session.token));
    await next();
    return undefined;
  };
}
