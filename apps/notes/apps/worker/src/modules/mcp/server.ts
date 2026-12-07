import {
  getTool,
  getToolResult,
  listTool,
  listToolResult,
  type NotesToolName,
  renameTool,
  renameToolResult,
  scopeRefusalResult,
  type ToolResult,
} from "@keel-notes/contracts/notes";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { drizzle } from "drizzle-orm/d1";
import type { Context } from "hono";

import type { AppEnv } from "../../env.ts";
import {
  announceNote,
  getNote,
  listNotes,
  type NotesDeps,
  renameNote,
  systemDeps,
} from "../notes/public.ts";
import type { TokenCaller } from "../tokens/public.ts";

const INSTRUCTIONS =
  "Keel Notes. Read a note with notes_get to learn its revision, then rename it with notes_rename at that revision. " +
  "Give each new change its own commandId (a UUID) and reuse it only to retry that same change. " +
  "A refusal comes back as an error result whose structuredContent names the public code.";

const INTERNAL_FAILURE: CallToolResult = {
  isError: true,
  content: [
    { type: "text", text: "The server could not complete the request." },
  ],
};

/**
 * Runs one tool call for the caller the token resolved to.
 *
 * The scope check comes first and is about the credential, so a token without
 * the scope never reaches an operation. The operation then does what it does
 * for the browser: it checks, in D1, that this person may reach this note.
 * The SDK would turn a thrown error into a result carrying the error's own
 * message, which could name a table or a column, so anything unexpected is
 * logged here with the request id and answered with a fixed sentence.
 */
async function call(
  c: Context<AppEnv>,
  caller: TokenCaller,
  tool: { name: NotesToolName; requiredScope: "notes:read" | "notes:write" },
  work: (deps: NotesDeps) => Promise<ToolResult<unknown>>,
): Promise<CallToolResult> {
  if (!caller.scopes.includes(tool.requiredScope)) {
    return scopeRefusalResult(tool);
  }
  try {
    return (await work(systemDeps(drizzle(c.env.DB)))) as CallToolResult;
  } catch (error) {
    console.error(`[${c.get("requestId")}] ${tool.name} failed`, error);
    return INTERNAL_FAILURE;
  }
}

/**
 * The MCP server for one request. It is stateless: nothing is remembered
 * between calls, so each request builds its own server for the caller its
 * token resolved to, and the caller's identity can't leak into another
 * request. Each tool takes the shared contract's description and schemas and
 * calls the same note operation the HTTP routes call.
 */
export function createNotesMcpServer(
  c: Context<AppEnv>,
  caller: TokenCaller,
): McpServer {
  // A client may show the title, website and icon beside the server's name.
  // A product with a public site of its own would give that address instead.
  const { origin } = new URL(c.req.url);
  const server = new McpServer(
    {
      name: "keel-notes",
      title: "Keel Notes",
      version: "0.1.0",
      websiteUrl: origin,
      icons: [
        {
          src: `${origin}/icon.svg`,
          mimeType: "image/svg+xml",
          sizes: ["any"],
        },
      ],
    },
    { instructions: INSTRUCTIONS },
  );

  server.registerTool(
    getTool.name,
    {
      title: getTool.title,
      description: getTool.description,
      inputSchema: getTool.inputSchema,
      outputSchema: getTool.outputSchema,
      annotations: getTool.annotations,
    },
    (input) =>
      call(c, caller, getTool, async (deps) =>
        getToolResult(await getNote(deps, caller.actor, input)),
      ),
  );

  server.registerTool(
    listTool.name,
    {
      title: listTool.title,
      description: listTool.description,
      inputSchema: listTool.inputSchema,
      outputSchema: listTool.outputSchema,
      annotations: listTool.annotations,
    },
    (input) =>
      call(c, caller, listTool, async (deps) =>
        listToolResult(await listNotes(deps, caller.actor, input)),
      ),
  );

  server.registerTool(
    renameTool.name,
    {
      title: renameTool.title,
      description: renameTool.description,
      inputSchema: renameTool.inputSchema,
      outputSchema: renameTool.outputSchema,
      annotations: renameTool.annotations,
    },
    (input) =>
      call(c, caller, renameTool, async (deps) => {
        const outcome = await renameNote(deps, caller.actor, input);
        const result = renameToolResult(outcome);
        if (outcome.ok) {
          // The same announcement the HTTP route makes, so an open page sees the change.
          announceNote(c, input.noteId);
        }
        return result;
      }),
  );

  return server;
}
