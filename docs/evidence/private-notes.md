# Evidence: save, retry and reopen a private note

Milestone 2 exit observation, run on 1 December 2026 against commit `b0a8b0f` on `keel/private-notes`. Everything ran locally; nothing was deployed.

## Environment

- Built client (`npm run build -w @keel-notes/web`) served with the API at one origin by `wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0`.
- Two isolated runs, each with its own `--persist-to` state directory and `WRANGLER_REGISTRY_PATH`, both migrated from empty D1:
  - **A** started on `127.0.0.1:53294`, restarted on the same state on `127.0.0.1:53477`.
  - **B** on `127.0.0.1:53328`, seeded with `scripts/seed.mjs` (synthetic `ada@example.com` and two notes).
- Real components: workerd, local D1, Better Auth sessions, Hono routes, the Notes web client in the Claude desktop in-app browser (Chromium). Nothing mocked. The lost reply was simulated by discarding the first HTTP response after the Worker had committed.
- Identities: in A, `owner@exit.test` and `outsider@exit.test`, both created through the real sign-up flow; in B, the seeded `ada@example.com`.

## Observations

| Actor | Action | Expected | Observed |
| --- | --- | --- | --- |
| Owner (browser, A) | Sign up on the sign-up page, create "Exit check" with the keyboard | Note saved, detail opens | Detail page showed the title and body |
| Owner (HTTP, A) | `POST /api/notes` with key `8e5fef42…`, reply discarded; repeat the same request | Same receipt, one note | Both replies `201 {"eventId":"60d6e8b3…","revision":1,"noteId":"35Q1EWf4…"}`, byte-identical; list shows one "Lost reply" note |
| Owner (HTTP, A) | Same key, different body | Refused | `409 command_id_reused`, `application/problem+json` with `requestId` |
| Worker A | Stop by PID, restart on the same state with new ports | Data and session survive | Browser reopened `/notes/Iu3FyCxN…` on the new port and showed the body without signing in again |
| Outsider (HTTP, A) | Read both Owner notes and a missing id; list; archive an Owner note | Same concealed 404 everywhere; empty list | Three identical `404 not_found` bodies; `{"items":[],"nextCursor":null}`; archive `404 not_found` |
| Outsider (HTTP, A) | Reuse the Owner's idempotency key | Must not return the Owner's receipt | Created the outsider's own note with a different `eventId`; receipts are scoped to the caller |
| Outsider (browser, A) | Sign in, open the Owner's note URL | Not-found view | "Not found. That note doesn't exist." |
| Ada (HTTP, B) | Sign in and list | B keeps only its own seed | "Shopping, Apples"; `owner@exit.test` does not exist in B (`401 invalid_credentials`) |

## Supporting evidence

- `npm run check` exit 0 at `b0a8b0f` (lint, typecheck, unit, store and Worker integration tests on real local D1, builds, skills).
- The browser lost-reply retry ("Retry save" and "Retry archive" reusing the same idempotency key), the double-submit guard and the deep link beyond the first list page were exercised by Playwright scripts against the same Worker setup during implementation.

## Not observed

- A deployed or preview environment, and Better Auth password hashing under a deployed Worker's CPU limit.
- The Vite dev server UI in a browser (the proxy was checked with curl only).
- Firefox and WebKit for the Notes app.
