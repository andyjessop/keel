# Public refusals and Problem Details

The domain operation returns a refusal such as `revision_conflict`. It has no HTTP status and no wording, because other entries (a socket, an MCP tool) may carry the same refusal. The HTTP adapter maps the refusal to a status and a problem document (RFC 9457) with the media type `application/problem+json`. Notes does this in one place: `refusal()` in `keel:apps/notes/apps/worker/src/modules/notes/http.ts` maps `revision_conflict`, `note_archived` and `command_id_reused` to 409, `invalid_cursor` to 400, and everything else, including `forbidden`, to 404.

The document's shape is `keel:apps/notes/packages/contracts/src/problem/public.ts`. `title`, `status`, `code` and `requestId` are required. `type` defaults to `about:blank`, so no per-code type URI has to be maintained. `detail` is one safe sentence for a person and `instance` is optional. Servers may add members. `code` is the stable public identifier a client may branch on. The same request id is also sent in the `x-request-id` response header, so a failure without a body can still be quoted. `keel:apps/notes/apps/worker/src/problem.ts` builds every problem response, and each route's contract says exactly which codes each status may carry (`problems` in `keel:apps/notes/packages/contracts/src/notes/api/notes-api.ts`), so the status table can't drift from what the route returns.

The status follows the cause:

- Malformed input is 400 with `invalid_request`. The detail names the fields that failed and never echoes their values.
- No session is 401 `unauthenticated`. Wrong sign-in details are 401 `invalid_credentials`.
- A request from the wrong origin or without a valid CSRF token is 403 (`forbidden`, `csrf_invalid`).
- A resource the caller may not see is 404 `not_found`, the same as one that doesn't exist, so nothing leaks about which notes exist. Authentication comes first, so a caller who isn't signed in learns nothing about a route's input rules.
- A state conflict is 409. A request that is well formed but that the operation refuses by its size is 413 (`too_large`: a reservation over the attachment limit), and bytes that are not what was reserved are 422 (`size_mismatch`, `integrity_mismatch`), with the message "Nothing was kept" because that is true: a failed upload replaces nothing.
- An unexpected failure is a safe 500 `internal_error`. The Worker logs the cause with the request id and sends the caller only a fixed sentence.

A socket can carry the same public refusal in its own framing: Notes closes with 4001 or 4003. An MCP tool carries it as a result with `isError` and the public code in `structuredContent` (`../keel-mcp/tool-results.md`), and answers a missing or revoked token with a 401 problem before any JSON-RPC. Whatever the entry, the client maps the parsed failure to `appFailure` or `userFacingDetail` with copy specific to the journey, never an arbitrary exception message, a token, SQL or an internal code, and it keeps a way to retry or refresh. Exercise conflict, invalid input, lost connectivity and denied access through the surface where the user sees the result.
