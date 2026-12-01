import { NOTES_MCP_PATH } from "@keel-notes/contracts/notes";
import { TOKEN_AUDIENCE } from "@keel-notes/contracts/tokens";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { drizzle } from "drizzle-orm/d1";
import type { Context, Hono } from "hono";

import type { AppEnv } from "../../env.ts";
import { problem } from "../../problem.ts";
import { resolveToken, systemDeps } from "../tokens/public.ts";
import { createNotesMcpServer } from "./server.ts";

const REALM = 'Bearer realm="keel-notes-mcp"';

/** The token in an `Authorization: Bearer` header, or undefined. Nothing else is looked at: not a cookie, not a query string. */
function bearer(c: Context<AppEnv>): string | undefined {
  return /^Bearer\s+(\S+)\s*$/i.exec(c.req.header("authorization") ?? "")?.[1];
}

function unauthenticated(c: Context<AppEnv>, presented: boolean): Response {
  const reply = problem(
    c,
    401,
    "unauthenticated",
    "Send a current access token as `Authorization: Bearer <token>`.",
  );
  reply.headers.set(
    "www-authenticate",
    presented ? `${REALM}, error="invalid_token"` : REALM,
  );
  return reply;
}

/**
 * Registers the MCP endpoint, Streamable HTTP, POST only.
 *
 * The caller is whoever the bearer token speaks for. The session cookie is
 * never read here, so a page in a browser can't act through this endpoint
 * just by being signed in. `sameOriginGuard` still refuses a request that
 * names a foreign Origin, which is what the MCP specification asks of a
 * server that a browser could be tricked into calling.
 *
 * It is stateless and answers each request with one JSON body, so it needs no
 * session storage and no open stream. GET would open a stream the server has
 * nothing to send on, and DELETE would end a session that doesn't exist, so
 * both are 405.
 */
export function registerMcp(app: Hono<AppEnv>): void {
  app.all(NOTES_MCP_PATH, async (c) => {
    if (c.req.method !== "POST") {
      const reply = problem(
        c,
        405,
        "method_not_allowed",
        "This endpoint accepts POST only.",
      );
      reply.headers.set("allow", "POST");
      return reply;
    }
    const presented = bearer(c);
    if (presented === undefined) {
      return unauthenticated(c, false);
    }
    const caller = await resolveToken(
      systemDeps(drizzle(c.env.DB)),
      presented,
      TOKEN_AUDIENCE,
    );
    if (caller === undefined) {
      return unauthenticated(c, true);
    }
    const server = createNotesMcpServer(c, caller);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(c.req.raw);
    } finally {
      await server.close();
    }
  });
}
