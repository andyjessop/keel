import type { Context } from "hono";

import type { AppEnv } from "../../env.ts";

/** The origins that may send unsafe requests: this Worker's own, plus configured extras. */
export function allowedOrigins(c: Context<AppEnv>): string[] {
  const extras = (c.env.TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  return [new URL(c.req.url).origin, ...extras];
}
