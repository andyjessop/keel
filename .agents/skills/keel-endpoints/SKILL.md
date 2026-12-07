---
name: keel-endpoints
description: "Read this when implementing or changing how a Keel client reads or writes data over HTTP. It shows how the feature’s shared Zod contract becomes a Hono route, a generated OpenAPI entry and an RTK Query endpoint that parses the actual response. Use it when wiring up a query or mutation, handling CSRF, or making sure a retry carries the original command ID. The Worker calls the authorised domain operation, so the browser and the API documentation describe the same request and result."
---

# HTTP endpoints

Read `worker-http.md` for how the Worker binds the shared contract to a route, and `../keel-contracts/SKILL.md` for the contract itself. The client imports the same schema from the contracts package; the rest of this skill is the client's side.

## When you need this

Use this skill when a module needs to read from or write to the server over HTTP, or when the server's responses or errors aren't handled correctly. Load `../keel/SKILL.md` first if you haven't.

The app has one RTK Query API in `src/api.ts`, created with `keelBaseQuery()` and no endpoints (declare the cache tag types it uses in `tagTypes`). Each module injects the endpoints it owns. This is `keel:apps/notes/apps/web/src/api.ts`:

```ts
import { createApi } from "@reduxjs/toolkit/query/react";
import { keelBaseQuery } from "@keel/core/http";

// The CSRF token is read structurally from the session module's slice, so this file imports no module.
export const api = createApi({
  reducerPath: "api",
  baseQuery: keelBaseQuery<{ session: { csrfToken: string | null } }>({
    csrf: (state) => state.session.csrfToken,
  }),
  tagTypes: ["Note"],
  endpoints: () => ({}),
});
```

Leave out `csrf` if the server doesn't use a CSRF token. Import `createApi` from `@reduxjs/toolkit/query/react` so endpoints get React hooks.

## What the base query does

The implementation and its tests are `keel:packages/core/src/http.ts` and `http.test.ts`.

- Sends requests only to the app's origin, with `accept: application/json` and same-origin credentials, using `origin` and `fetch` from the store's `extra`.
- Needs every request to say what a success looks like: a Zod `schema` for a response with a body, or `empty: true` for one without (such as 204). A body that doesn't match the schema fails with `INVALID_RESPONSE`. A missing body where a schema was declared fails with `EMPTY_RESPONSE`, and a body where `empty: true` was declared fails with `UNEXPECTED_BODY`, so "nothing came back" is never mistaken for "nothing was expected". Nothing is ever cast.
- Turns every failure into a `RequestError`, a plain object `{ status, code, detail, requestId }`. `status` is the HTTP status, or 0 when no response arrived (`NETWORK`, `ABORTED`). It reads an error body only when the response is `application/problem+json` (RFC 9457): `code` and `detail` come from that document, and `requestId` from it or the `x-request-id` header. Any other error body, such as a proxy's HTML page, is ignored, so `code` is `HTTP_<status>` and `detail` is empty. A malformed problem document gives `INVALID_PROBLEM`.
- Sends JSON for a `body`, or, for `bytes` (a `Blob` or `File`), the file itself as `application/octet-stream`, for a route that streams its body (Notes' attachment upload). It takes the same CSRF token and idempotency key, and a retry inside the call sends the same blob again. A request with both fails with `AMBIGUOUS_BODY` before anything is sent.
- Adds an `idempotency-key` header to every mutation. A request without `commandId` gets a fresh key, so each new intent has its own. A request that passes `commandId` sends that key instead, which is how the app replays the same intent after an uncertain outcome (`mutations.md`).
- Sends the CSRF token on every mutation, from `csrf`. A mutation with no token fails with status 401 without being sent, unless its request sets `csrf: false` (only for mutations that run before there is a session, such as signing in).
- Retries after a network failure only if `retries` is set (default 0). A retry inside the call reuses the call's idempotency key.

## Rules

- **K-10** Endpoints are injected by their owning module and parse responses with a schema.
- **K-12** Errors reach state and UI only through `appFailure`, with a journey-specific fallback.
- **K-15** No secrets in the browser. Session state is a cache, not a permission. Mutations carry an idempotency key that retries reuse.

## Tasks

| Task | Read |
| --- | --- |
| Bind a shared contract to a Hono route and the generated OpenAPI document | `worker-http.md` |
| Read data: a query with a schema, shaped for lookups by id | `queries.md` |
| Write data: a mutation, and keeping the cache right after it | `mutations.md` |
| Put a request's failure into state or on screen | `../keel-errors/SKILL.md` |
| Make a route wait for a query | `../keel-requirements/helpers.md` |
| Test an endpoint | `../keel-store-tests/server-responses.md` |

## Review checklist

- Each endpoint is injected in the module that owns its data.
- Every endpoint declares its success as a Zod `schema` or `empty: true`, and no response, header or parameter is cast.
- A mutation whose outcome can be uncertain takes its `commandId` as an argument, so the caller keeps the key of the intent and replays it.
- Lists are shaped for lookups by id in `transformResponse`.
- Mutations invalidate, update or reload the data they change, unless a live query will deliver it.
- Only mutations that run before a session exists set `csrf: false`.
- No token, key or secret is read, stored or logged in the client, beyond the CSRF token the server hands out.

## Done

Prove success and failure paths with `../keel-store-tests/SKILL.md`, then verify with `../keel-verify/SKILL.md`.
