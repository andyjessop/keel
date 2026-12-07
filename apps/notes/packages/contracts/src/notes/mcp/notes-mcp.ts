import { z } from "zod";
import { tokenScope } from "../../tokens/model.ts";
import {
  getInput,
  listInput,
  listOutcome,
  PAGE_SIZE_DEFAULT,
  PAGE_SIZE_MAX,
  readOutcome,
  renameInput,
  renameOutcome,
} from "../operations.ts";

/** Where the Worker serves the MCP endpoint, and the audience a token must carry to use it. */
export const NOTES_MCP_PATH = "/api/mcp";

/**
 * The one refusal the MCP binding adds to what the operations can say. It is
 * about the credential, not the note, so it belongs to this transport and not
 * to `operations.ts`: the HTTP routes never answer it, because they accept no
 * token at all.
 */
export const scopeRefusal = z.strictObject({
  ok: z.literal(false),
  refusal: z.strictObject({
    code: z.literal("insufficient_scope"),
    requiredScope: tokenScope,
  }),
});

/**
 * Every tool's output is an object with one member, `result`, which is the
 * operation's own outcome (plus the scope refusal). MCP requires the root of
 * `outputSchema` and of `structuredContent` to be an object, and keeping the
 * operation's outcome whole inside it means a client sees exactly what the
 * HTTP adapter's callers see.
 */
// biome-ignore lint/nursery/useExplicitType: the inferred type carries the outcome into the tool's output schema.
const outputOf = <S extends z.ZodType>(outcome: S) =>
  z.strictObject({ result: z.union([outcome, scopeRefusal]) });

export const getTool = {
  name: "notes_get",
  title: "Read a note",
  description:
    "Read one note you can access, with its body and its current revision. Use the revision when renaming the note.",
  requiredScope: "notes:read",
  inputSchema: getInput,
  outputSchema: outputOf(readOutcome),
  // Every tool sets all three of readOnlyHint, destructiveHint and
  // openWorldHint. MCP ignores destructiveHint on a read-only tool, but some
  // directories refuse a server whose tools leave one out.
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
} as const;

/** The list tool's own input: the page size may be left out. */
export const listToolInput = listInput.extend({
  limit: z.int().min(1).max(PAGE_SIZE_MAX).default(PAGE_SIZE_DEFAULT),
});
export const listTool = {
  name: "notes_list",
  title: "List notes",
  description:
    "List the active notes of a notebook you belong to, newest change first, without their bodies. Leave notebookId out for your personal notebook. Pass nextCursor back as cursor for the next page.",
  requiredScope: "notes:read",
  inputSchema: listToolInput,
  outputSchema: outputOf(listOutcome),
  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  },
} as const;

export const renameTool = {
  name: "notes_rename",
  title: "Rename a note",
  description:
    "Rename a note you can access, at the revision you last read. Use a new commandId (a UUID) for each new change, and the same commandId only to retry that same change: a retry returns the original receipt instead of renaming twice.",
  requiredScope: "notes:write",
  inputSchema: renameInput,
  outputSchema: outputOf(renameOutcome),
  // A rename overwrites the old title, so it is not a purely additive change.
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  },
} as const;

export const notesTools = [getTool, listTool, renameTool] as const;
export type NotesToolName = (typeof notesTools)[number]["name"];

/** What a tool call returns. `isError` is true for every refusal, domain or scope. */
// A type alias, not an interface: the SDK wants a shape with an index signature.
export type ToolResult<T> = {
  structuredContent: T;
  isError: boolean;
  content: { type: "text"; text: string }[];
};

const REFUSALS: Record<string, string> = {
  forbidden: "You can't read that note.",
  not_found: "That note doesn't exist, or you can't reach it.",
  revision_conflict:
    "The note has changed since you read it. Read it again with notes_get and retry with its current revision.",
  note_archived: "An archived note can't be changed.",
  command_id_reused:
    "That commandId was already used for a different change. Use a new commandId for a new change.",
  invalid_cursor: "That page cursor is not valid. Start again without one.",
};

/** A safe sentence for a refusal. It never carries more than the public code does. */
export function refusalText(refusal: {
  code: string;
  requiredScope?: string;
}): string {
  if (refusal.code === "insufficient_scope") {
    return `This token doesn't have the ${refusal.requiredScope} scope, so it can't do that.`;
  }
  return REFUSALS[refusal.code] ?? "The request was refused.";
}

function build<S extends z.ZodType<{ result: { ok: boolean } }>>(
  schema: S,
  untrusted: unknown,
  success: (result: z.infer<S>["result"]) => string,
): ToolResult<z.infer<S>> {
  // Parsing is the check that nothing private, and nothing the contract
  // doesn't name, leaves through this door.
  const structuredContent: z.infer<S> = schema.parse({ result: untrusted });
  const result = structuredContent.result;
  const refusal = (result as { refusal?: { code: string } }).refusal;
  return {
    structuredContent,
    isError: !result.ok,
    content: [
      {
        type: "text",
        text:
          result.ok || refusal === undefined
            ? success(result)
            : refusalText(refusal),
      },
    ],
  };
}

export function getToolResult(
  untrusted: unknown,
): ToolResult<z.infer<typeof getTool.outputSchema>> {
  return build(getTool.outputSchema, untrusted, (result) => {
    if (!result.ok || !("snapshot" in result)) {
      return "";
    }
    const { note, revision } = result.snapshot;
    return `${note.title} (revision ${revision}${note.archived ? ", archived" : ""}, updated ${note.updatedAt})\n\n${note.body}`;
  });
}

export function listToolResult(
  untrusted: unknown,
): ToolResult<z.infer<typeof listTool.outputSchema>> {
  return build(listTool.outputSchema, untrusted, (result) => {
    if (!result.ok || !("page" in result)) {
      return "";
    }
    const lines = result.page.items.map(
      (item) => `${item.id}  revision ${item.revision}  ${item.title}`,
    );
    const more =
      result.page.nextCursor === null
        ? ""
        : `\nMore notes: pass cursor ${result.page.nextCursor}`;
    return lines.length === 0 ? "No notes." : `${lines.join("\n")}${more}`;
  });
}

export function renameToolResult(
  untrusted: unknown,
): ToolResult<z.infer<typeof renameTool.outputSchema>> {
  return build(renameTool.outputSchema, untrusted, (result) =>
    result.ok && "receipt" in result
      ? `Note renamed. It is now at revision ${result.receipt.revision}.`
      : "",
  );
}

/** The result for a call whose token lacks the scope the tool needs. */
export function scopeRefusalResult(tool: {
  requiredScope: z.infer<typeof tokenScope>;
  name: NotesToolName;
}): ToolResult<{
  result: z.infer<typeof scopeRefusal>;
}> {
  const result = {
    ok: false as const,
    refusal: {
      code: "insufficient_scope" as const,
      requiredScope: tool.requiredScope,
    },
  };
  return {
    structuredContent: { result: scopeRefusal.parse(result) },
    isError: true,
    content: [{ type: "text", text: refusalText(result.refusal) }],
  };
}
