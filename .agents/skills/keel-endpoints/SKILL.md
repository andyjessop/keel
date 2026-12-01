---
name: keel-endpoints
description: Adds and changes HTTP endpoints in a Keel application with RTK Query and keelBaseQuery, covering queries with Zod schemas, mutations with idempotency keys, CSRF, retries, cache updates and request errors. Use only in a Keel application (one that depends on @keel/core) when the app needs to read from or write to the server over HTTP, or when a response's shape or an error is handled wrongly. For data pushed over WebSockets, use keel-live.
---

# HTTP endpoints

## When you need this

Use this skill when a module needs to read from or write to the server over HTTP, or when the server's responses or errors aren't handled correctly. Load `../keel/SKILL.md` first if you haven't.

The app has one RTK Query API in `src/api.ts`, created with `keelBaseQuery()` and no endpoints. Each module injects the endpoints it owns. This is `keel:apps/notes/apps/web/src/api.ts`:

```ts
import { createApi } from "@reduxjs/toolkit/query/react";
import { keelBaseQuery } from "@keel/core/http";

// The CSRF token is read structurally from the session module's slice, so this file imports no module.
export const api = createApi({
  reducerPath: "api",
  baseQuery: keelBaseQuery<{ session: { csrfToken: string | null } }>({
    csrf: (state) => state.session.csrfToken,
  }),
  tagTypes: [],
  endpoints: () => ({}),
});
```

Leave out `csrf` if the server doesn't use a CSRF token. Import `createApi` from `@reduxjs/toolkit/query/react` so endpoints get React hooks.

## What the base query does

The implementation and its tests are `keel:packages/core/src/http.ts` and `http.test.ts`.

- Sends requests only to the app's origin, with `accept: application/json` and same-origin credentials, using `origin` and `fetch` from the store's `extra`.
- Parses a success body with the request's Zod `schema`. A body that doesn't match fails with code `INVALID_RESPONSE`, and a body on a request with no schema fails with `NO_SCHEMA`. Nothing is ever cast. An empty response (such as 204) succeeds with no data.
- Turns every failure into a `RequestError`, a plain object `{ status, code, detail, requestId }`. `status` is the HTTP status, or 0 when no response arrived (`NETWORK`, `ABORTED`). `detail` is the server's own sentence from a problem document, or empty. `requestId` comes from the body or the `x-request-id` header.
- Adds an `idempotency-key` header to every mutation, generated once per call.
- Sends the CSRF token on every mutation, from `csrf`. A mutation with no token fails with status 401 without being sent, unless its request sets `csrf: false` (only for mutations that run before there is a session, such as signing in).
- Retries after a network failure only if `retries` is set (default 0). A retry reuses the call's idempotency key.

## Rules

- **K-10** Endpoints are injected by their owning module and parse responses with a schema.
- **K-12** Errors reach state and UI only through `appFailure`, with a journey-specific fallback.
- **K-15** No secrets in the browser. Session state is a cache, not a permission. Mutations carry an idempotency key that retries reuse.

## Tasks

| Task | Read |
| --- | --- |
| Read data: a query with a schema, shaped for lookups by id | `queries.md` |
| Write data: a mutation, and keeping the cache right after it | `mutations.md` |
| Put a request's failure into state or on screen | `../keel-errors/SKILL.md` |
| Make a route wait for a query | `../keel-requirements/helpers.md` |
| Test an endpoint | `../keel-store-tests/server-responses.md` |

## Review checklist

- Each endpoint is injected in the module that owns its data.
- Every endpoint with a response body has a Zod schema, and no response, header or parameter is cast.
- Lists are shaped for lookups by id in `transformResponse`.
- Mutations invalidate or update the data they change, unless a live query will deliver it.
- Only mutations that run before a session exists set `csrf: false`.
- No token, key or secret is read, stored or logged in the client, beyond the CSRF token the server hands out.

## Done

Prove success and failure paths with `../keel-store-tests/SKILL.md`, then verify with `../keel-verify/SKILL.md`.
