import { getInput, readOutcome, renameInput, renameOutcome } from "../operations.ts";
import { z } from "zod";

// Object root for MCP outputSchema and structuredContent.
// The nested discriminated result reuses the actual operation schema.
export const getTool = {
  name: "notes_get",
  title: "Read a note",
  description: "Read a note you may access and its current revision.",
  inputSchema: getInput,
  outputSchema: z.strictObject({ result: readOutcome }),
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
};
export const renameTool = {
  name: "notes_rename",
  title: "Rename a note",
  description: "Rename an accessible note at the supplied revision. Reuse commandId for the same retry.",
  inputSchema: renameInput,
  outputSchema: z.strictObject({ result: renameOutcome }),
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
};

export function renameToolResult(untrusted: unknown) {
  const structuredContent = renameTool.outputSchema.parse({ result: untrusted });
  const result = structuredContent.result;
  return {
    structuredContent,
    isError: !result.ok,
    content: [{ type: "text" as const, text: result.ok ? "Note renamed." : result.refusal.code }],
  };
}
