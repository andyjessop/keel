# Discovery and results

Use the contracts skill's `examples/src/notes/mcp/notes-mcp.ts` as the small specimen, and `keel:apps/notes/packages/contracts/src/notes/mcp/notes-mcp.ts` as the real file. In Notes the tools are `notes_get`, `notes_list` and `notes_rename`. Use the actual operation names in another feature.

**What a tool returns.** Validate result objects before constructing the SDK response. Success returns `{structuredContent: { result }, content: [{type: "text", text: ...}]}`, where `result` is the operation's outcome (`{ ok: true, receipt }`). A business refusal returns the declared refusal object in the same place (`{ ok: false, refusal: { code } }`), a safe sentence in the text, and `isError: true`. The text never carries more than the public code does. `getToolResult`, `listToolResult` and `renameToolResult` in the contracts file build these, and each parses its input with the tool's output schema, so a field the contract doesn't name makes the call throw rather than leave the Worker.

**Four kinds of failure, and how a client tells them apart.**

| Failure | What the client receives | How to tell |
| --- | --- | --- |
| A domain refusal (`not_found`, `revision_conflict`, `note_archived`, `command_id_reused`, `invalid_cursor`) | A result with `isError: true` and `structuredContent.result` `{ ok: false, refusal: { code } }` | `structuredContent` is present and has the public code |
| A refusal about the credential (`insufficient_scope`) | The same, with `refusal: { code: "insufficient_scope", requiredScope }`. It is a member of each tool's output schema, so a client that validates results keeps working | the code names the scope the token lacks |
| Invalid arguments, or a tool that doesn't exist | In SDK 1.32.2, a result with `isError: true`, no `structuredContent`, and text that starts with the JSON-RPC code (`MCP error -32602: Input validation error: ...`) | no `structuredContent` |
| No token, a bad, revoked or expired token | An HTTP 401 with `www-authenticate: Bearer`, before any JSON-RPC. The SDK client throws an error whose `code` is 401 and whose message carries the problem body (the official Inspector CLI instead reports `auth_required`, because it reads a 401 as an OAuth challenge) | the call fails rather than returns |

The SDK decides the third row, not Notes: check the installed version's behaviour when you upgrade it, because a future version may return a JSON-RPC error instead. An excluded caller gets `not_found`, the same as for a note that doesn't exist, because the operation answers that way for every entry.

MCP tool input needs no route parameters or HTTP mutation headers. The rename tool's commandId means exactly what the HTTP adapter reads from Idempotency-Key. Demonstrate cross-transport replay by issuing one authorised tool call, then sending the same command through HTTP, with the same person's cookie and an `idempotency-key` header equal to the commandId. Compare the receipt and confirm one revision change. `keel:apps/notes/apps/worker/src/mcp.integration.test.ts` does this in both directions.
