import { SESSION_COOKIE } from "@keel-notes/contracts/session";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import type { DrizzleD1Database } from "drizzle-orm/d1";

import { authPlugins } from "./plugins.ts";
import * as schema from "./schema.ts";

export interface AuthOptions {
  db: DrizzleD1Database;
  /** Signs the session cookie. A Worker secret. */
  secret: string;
  /** The origin this request arrived at. Better Auth builds its URLs from it. */
  origin: string;
  /** Origins that may call Better Auth with a browser's Origin header. */
  trustedOrigins: string[];
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Local development is plain HTTP; everything else must be HTTPS-only. */
export function isLocalHost(hostname: string): boolean {
  return LOCAL_HOSTS.has(hostname) || hostname.endsWith(".localhost");
}

/**
 * Better Auth, backed by the app's D1 database through Drizzle. Accounts are
 * email and password; `plugins.ts` says what else is on. Built per request because the origin and bindings come from
 * the request; construction is cheap compared with hashing a password.
 *
 * The session cookie is HttpOnly and SameSite=Lax. It is Secure everywhere
 * except localhost, where browsers would refuse to send it over HTTP.
 */
// biome-ignore lint/nursery/useExplicitType: Better Auth's inferred type carries the endpoints we call.
export function createAuth(options: AuthOptions) {
  const secure = !isLocalHost(new URL(options.origin).hostname);
  return betterAuth({
    appName: "Keel Notes",
    baseURL: options.origin,
    secret: options.secret,
    trustedOrigins: options.trustedOrigins,
    database: drizzleAdapter(options.db, {
      provider: "sqlite",
      schema,
      // D1 has no interactive transactions; the adapter runs steps in order.
      transaction: false,
    }),
    emailAndPassword: { enabled: true, autoSignIn: true },
    plugins: authPlugins(),
    advanced: {
      // A stable cookie name, with no __Secure- prefix, so the OpenAPI
      // document can name it. Secure is set explicitly below instead.
      useSecureCookies: false,
      cookies: { session_token: { name: SESSION_COOKIE } },
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
