# @keel-notes/contracts

The public wire shapes the Notes web client and Worker share, as Zod schemas and the types inferred from them. Nothing here may import Hono, Drizzle, Wrangler or Cloudflare types, React, Redux, XState, or anything under `apps/`: `keel-lint --runtime contracts` rejects those imports.

Each feature is a folder under `src/` with a `public.ts`, exported as a package subpath in `package.json`. There are four:

- `./problem`: the RFC 9457 problem body every API error uses (`code`, `requestId`), and the helpers that document failures in OpenAPI.
- `./session`: the public session (`{ user: { id, name }, csrfToken }`), sign-in and sign-up input, the session cookie and CSRF header names, and the session routes.
- `./notebooks`: the notebook summary (`id`, `name`, `role`, `personal`, `revision`), a member (public user id, name and role, never an email), the list, add-member and remove-member commands with their receipts and refusals, and the HTTP routes. Adding and removing are checked against the `membersRevision` that listing members returns.
- `./notes`: the note, its list and detail projections, the create, list, get, rename and archive inputs, receipts and refusals, and the HTTP routes. A mutation's `commandId` travels in the `idempotency-key` header. The Worker's Drizzle rows and its actor type are not here.
