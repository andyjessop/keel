# @keel-starter/contracts

The public wire shapes the starter web client and Worker share, as Zod schemas and the types inferred from them. Nothing here may import Hono, Drizzle, Wrangler or Cloudflare types, React, Redux, XState, or anything under `apps/`: `keel-lint --runtime contracts` rejects those imports.

Each feature is a folder under `src/` with a `public.ts`, exported as a package subpath in `package.json`. At the moment there is one: `./problem`, the RFC 9457 problem body the Worker returns for API errors (with its required `requestId`) and the helpers a route contract uses to declare its responses: `problemOf`, `failure`, `success` and `commonProblems`. It is the same file as in the Notes example.
