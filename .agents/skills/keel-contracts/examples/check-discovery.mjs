// Protocol discovery only. No Worker or persistent domain implementation.
import assert from "node:assert/strict";
import { OpenAPIHono, createRoute } from "@hono/zod-openapi";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { getNoteRoute, renameNoteRoute, sessionScheme, csrfScheme, SESSION_COOKIE, getTool, renameTool, renameToolResult } from "./src/notes/public.ts";

const app = new OpenAPIHono();
app.openAPIRegistry.registerComponent("securitySchemes", "session", sessionScheme);
app.openAPIRegistry.registerComponent("securitySchemes", "csrf", csrfScheme);
for (const route of [getNoteRoute, renameNoteRoute]) {
  app.openAPIRegistry.registerPath(createRoute(route));
}
app.doc31("/api/openapi.json", {
  openapi: "3.1.0", info: { title: "Keel Notes contract specimen", version: "1.0.0" },
});
const response = await app.request("/api/openapi.json");
assert.equal(response.status, 200);
const document = await response.json();
const read = document.paths[getNoteRoute.path].get;
const rename = document.paths[renameNoteRoute.path].post;
assert.equal(read.operationId, getTool.name);
assert.equal(rename.operationId, renameTool.name);
assert.deepEqual(read.security, [{ session: [] }]);
assert.deepEqual(rename.security, [{ session: [], csrf: [] }]);
assert.equal(document.components.securitySchemes.session.in, "cookie");
assert.equal(document.components.securitySchemes.session.name, SESSION_COOKIE);
assert.equal(document.components.securitySchemes.csrf.in, "header");
for (const [location, name] of [["path", "noteId"], ["header", "idempotency-key"], ["header", "x-csrf-token"]]) {
  assert.ok(rename.parameters.some(p => p.in === location && p.name === name && p.required));
}
assert.deepEqual(rename.requestBody.content["application/json"].schema.required.toSorted(), ["expectedRevision", "title"]);
assert.ok(rename.responses["409"].content["application/problem+json"]);
if (process.argv.includes("--print-openapi")) console.log(JSON.stringify(document, null, 2));

const server = new McpServer({ name: "notes-contract-specimen", version: "1" });
server.registerTool(getTool.name, getTool, () => {
  const structuredContent = getTool.outputSchema.parse({ result: { ok: false, refusal: { code: "not_found" } } });
  return { structuredContent, isError: true, content: [{ type: "text", text: "Note unavailable." }] };
});
server.registerTool(renameTool.name, renameTool, () =>
  renameToolResult({ ok: false, refusal: { code: "revision_conflict" } }),
);
const client = new Client({ name: "specimen-reader", version: "1" });
const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
try {
  await server.connect(serverSide);
  await client.connect(clientSide);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).toSorted(), ["notes_get", "notes_rename"]);
  for (const tool of tools) {
    assert.equal(tool.inputSchema.type, "object");
    assert.equal(tool.outputSchema.type, "object");
  }
  const reply = await client.callTool({ name: "notes_rename", arguments: {
    noteId: "n1", commandId: "bc35bc4f-2ad5-49a9-9e31-3bb37601ad94", expectedRevision: 7, title: "Minutes",
  } });
  assert.equal(reply.isError, true);
  assert.deepEqual(reply.structuredContent, { result: { ok: false, refusal: { code: "revision_conflict" } } });
} finally {
  await client.close();
  await server.close();
}
console.error("Passed generated Hono OpenAPI and official MCP SDK discovery/refusal checks.");
