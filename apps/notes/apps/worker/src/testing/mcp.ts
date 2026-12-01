import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

import type { TestWorker } from "./worker.ts";

/**
 * An MCP client built from the official SDK, speaking Streamable HTTP to the
 * Worker's `/api/mcp` with a bearer token, as an MCP host would. It has no
 * cookie and no Origin header: it is a program, not a browser.
 */
export async function connectMcp(
  worker: TestWorker,
  token: string,
): Promise<Client> {
  const client = new Client({ name: "notes-test-client", version: "1" });
  const transport = new StreamableHTTPClientTransport(
    new URL("/api/mcp", worker.origin),
    { requestInit: { headers: { authorization: `Bearer ${token}` } } },
  );
  await client.connect(transport);
  return client;
}
