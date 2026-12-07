# Release record: the full-stack kit

This is the record for the first release that joins the new design system, the Notes reference app, the starter and the skills into one matched set. It says what the release contains, which inputs it was built from, which versions were tested and which acceptance journeys were observed. It is deliberately strict. A journey is "observed" only when the whole observation the acceptance guide asks for was made and written down. Everything else is "partly observed" or "unobserved", with the missing part named.

Nothing here was deployed. Every observation ran locally under `wrangler dev --local`, on emulated D1, R2, Queues and Durable Objects.

## What this release is

- **The design system.** `@keel/ds` replaces `@keel/design-system`. It is imported from a frozen source snapshot and maintained in this repository from now on, so the components and the skills that teach them share a commit. `docs/ds/legacy-cutover.md` records what the old package offered and what replaced each use.
- **A full-stack Notes app.** `apps/notes` is a complete app with sign-in, private and shared notes, live notebooks, an outbox and queue, R2 attachments and MCP. Its tests and the records in `docs/evidence` are what the skills teach from.
- **A starter and a generator.** `apps/starter` carries the Worker foundation (request ids, problem responses, D1 helpers, a test harness). `scripts/new-app.mjs` copies it into a new app outside this checkout, with Keel pinned as a submodule, and `--with-auth` adds the session module from Notes.
- **36 skills** in `.agents/skills`, a timed-hold example that runs in `npm run check`, and rules K-01 to K-27.

The Keel commit is not written here. `npm run publish:skills` sets `keel-commit` to the commit it is run on, from a clean tree, and that stamped value is the release's source SHA. A record written before that commit exists can't contain it without inventing one.

## The four review branches

They are linear. Each contains the one before, and they are meant to be reviewed and merged in this order.

| Order | Branch | What a reviewer can do when it lands |
| --- | --- | --- |
| 1 | `keel/replace-design-system` | Open the catalogue and the Service Desk pilot with the new design system. Notes and the starter use it. The legacy package is deleted. |
| 2 | `keel/private-notes` | Start from an empty local D1, sign in with two accounts, save a private note, recover a lost acknowledgement and check that only the owner can read it. |
| 3 | `keel/shared-notes` | Share a notebook, watch it update live and recover after a dropped connection, deliver a committed event through the outbox and queue, attach and download a file, and rename a note over MCP. |
| 4 | `keel/full-stack-starter` | Generate an app from the starter (with or without sign-in), build a booking feature in it, and find the lifecycle, Worker-test and verification guidance in the skills. |

## Design-system input

| Input | SHA-256 |
| --- | --- |
| `sources/ds-source.zip` (frozen source of the design system, its catalogue and its tests) | `400ee5a6cf255d8a778d305ef2dbfda84e6b2d53243c18c5ed367476a6ff8efb` |
| `sources/ds-source.sha256` (per-file manifest of the zip's contents) | `3f36441635540f82ba4275275a192bcae189c752da9d074c04da84ec21b37e0a` |
| `sources/ds-import.patch` (the edits applied to the import) | `cf22faa13e40a03f84a924860305b999d2b47b6ccf23250b7bb939f0d78f02ed` |

These files are part of the kit bundle the work was built from, not of this repository. The three checksums were recomputed from the bundle's files when this record was written and match.

The baseline reproduced on the imported source before Keel's own changes was 101 browser component tests, 97 Playwright tests and 36 Service Desk tests across three engines (Chromium, Firefox and WebKit). `npm run check` runs the catalogue's tests in Chromium, and `npm run test:engines` repeats the Service Desk workflow and the state-conflict audit in all three; CI runs both.

## Tested versions

| Item | Version or value | Where it comes from |
| --- | --- | --- |
| Upstream Cloudflare skills | `cloudflare/skills` at `ff191de7d903788eceaf516a514ae7d3b56b924a` | `keel-maintain/upstream.md`. It is an inventory pin for file availability. Nobody has promoted it to a tested pin by exercising each of those skills. What was exercised is the stack in the next rows. |
| Worker compatibility date | `2026-11-29`, no compatibility flags | `apps/notes/apps/worker/wrangler.jsonc` and `apps/starter/apps/worker/wrangler.jsonc` |
| Wrangler | 4.170.0 | `package-lock.json` |
| workerd | 1.20261129.1 | `package-lock.json` |
| Miniflare | 5.20261129.0-beta | `package-lock.json` |
| `@cloudflare/workers-types` | 5.20261129.1 | `package-lock.json` |
| Hono | 4.13.23 | `package-lock.json` |
| `@hono/zod-openapi` | 1.6.3 | `package-lock.json` |
| Drizzle ORM / drizzle-kit | 0.45.4 / 0.31.11 | `package-lock.json` |
| Better Auth | 1.7.29 | `package-lock.json` |
| MCP TypeScript SDK (`@modelcontextprotocol/sdk`) | 1.32.2 | `package-lock.json` |
| XState | 5.33.4 | `package-lock.json` |
| Zod | 4.6.5 | `package-lock.json` |
| Playwright (`@playwright/test`) | 1.65.1 | `package-lock.json` |
| Node | 22. CI uses `node-version: 22`; the observations ran on 22.22.2. The repository does not pin an exact Node version, by the owner's decision. | `.github/workflows/check.yml` |

Bindings the observations used: D1 `DB`, an R2 bucket `ATTACHMENTS`, a Queue producer and consumer `EVENTS`, one SQLite-backed Durable Object class `NotebookObject` and a cron trigger. The booking app built from the starter used D1, two Queues and a cron trigger.

## Checks run when this record was written

`npm run check` at the repository root exited 0 on Node 22.22.2 with this record's edits as the only uncommitted changes (code and skills were committed at `569dd2b`). That included `check:examples` (the timed hold: 79 passed, 0 failed; the notes contract and discovery checks; the decision evaluator) and `check:skills` ("36 skills, 0 problems"), 101 browser component tests and 97 Playwright tests in Chromium, matching the baseline. `npm run test:engines` was not re-run in this pass, so the three-engine figure above is the earlier reproduction.

## Acceptance

The rows are those of `guides/acceptance.md` in the kit bundle, in the same order, with the reservation-race paragraph under the first table added as its own row. "Booking app" means the app a fresh agent generated from the starter and built a hold-and-confirm feature in, then extended with a waitlist. Its code is not in this repository. Copies of its plan and verification notes, taken at its commit `7b330d9`, are in [booking-app/](booking-app/) (`first-slice.md`, `verification.md`, `waitlist.md`, `waitlist-verification.md`), and the observations below cite them.

Statuses: **observed** means the whole observation the guide asks for was made and recorded; **partly observed** means some of it was observed and recorded and the rest is named in the last column (the guide has no such status; read it as "observed for the named part, unobserved for the rest"); **unobserved** means none of it was. Nothing was contradicted.

| # | Outcome | Status | What observed it | What was not observed |
| --- | --- | --- | --- | --- |
| 1 | Start the right app | Partly observed | The booking app's `first-slice.md` records an approved last-place PRD, compares D1 with a Durable Object per event and chooses D1 because the promise needs no cross-event atomic write. | An interview with a person (the agent recorded assumptions because there was no one to ask), the page-colour change leaving the choice intact, and a decisive unknown becoming a named experiment. |
| 2 | Save privately | Observed | [private-notes.md](../evidence/private-notes.md): two real accounts, empty D1, built client served by Wrangler, create, restart on the same state, reopen, owner-only reads with the denied request inspected. | Firefox and WebKit. |
| 3 | Retry a committed change | Partly observed | private-notes.md: the first reply was discarded, the repeat returned the same receipt and one note, and the same key with a different body was refused. Booking app scenario 2: a lost hold reply, restart, the same command id returned the identical hold, and places left fell once. | A live revocation followed by a replay. That is covered by Worker integration tests only. |
| 4 | Run concurrently | Partly observed | private-notes.md: two runs, each with its own state directory and Wrangler registry, on separate ports. A was restarted and kept its data, and B did not see A's accounts. | Both runs started from the same closed synthetic seed (A was created by sign-up, B by the seed script), and the change-A, refresh-B sequence from one shared starting state. |
| 5 | Use public HTTP | Partly observed | Live: problem documents with `requestId`, 409 `command_id_reused` and `revision_conflict`, 401 and 404 refusals. Tests: the OpenAPI documents' contents and the CSRF and origin checks (Notes' and the booking app's `app.integration.test.ts`). In a freshly generated app, `GET /api/openapi.json` served a document and a request without the CSRF token was refused 403 `csrf_invalid`. | A side-by-side comparison of the served OpenAPI document with the actual 400 and 409 responses for malformed and stale writes through a browser and an HTTP client. |
| 6 | Resolve route existence | Partly observed | private-notes.md: an outsider opening an owner's note URL got the not-found view. live-notebooks.md: "Try again" after an injected failure of the first list load. | A recorded run of an authorised note beyond the first list page (Playwright scripts exercised it during implementation, with no result written down), and a transport outage on the route lookup itself. |
| 7 | Share and recover | Observed | [shared-notebooks.md](../evidence/shared-notebooks.md) and [live-notebooks.md](../evidence/live-notebooks.md): three browser contexts with real sockets, a dropped and refused socket that converged after reconnect, removal during an open subscription with a positive-control client that kept receiving, and a restart. | A real network drop (the socket was closed by Playwright), a Durable Object evicted by the platform, Firefox and WebKit. |
| 8 | Consume a public event | Partly observed | [note-events.md](../evidence/note-events.md): the real outbox, local Queue and consumer, a stop after the send, redelivery, and the fast path switched off, with one activity line per event. | A live skipped revision, quarantine and delivery after a removal (integration tests only), and a Worker killed between commit and notification (the failure was injected by a variable). |
| 9 | Expose an MCP operation | Observed | [notes-mcp.md](../evidence/notes-mcp.md): the SDK's own client and the MCP Inspector discovered the tools, called them, parsed structured output, replayed through HTTP with the same receipt and one effect in D1, and an excluded caller, a read-only token, a revoked token and malformed arguments were each refused. | A real MCP host such as Claude Desktop, a token reaching expiry on a real clock, and a deployed endpoint. |
| 10 | Retain uploaded bytes | Observed | [attachments.md](../evidence/attachments.md): a 300 KiB random file uploaded through the page, an injected finalise failure, retry, download compared byte for byte, a user outside the notebook refused, and an abandoned reservation reclaimed by the sweep without losing the successful one. | Real R2 and a real Worker death between R2 and D1 (the interruption was injected), a file near the 10 MiB limit through the browser, and the sweep racing a slow upload. |
| 11 | Recover a lifecycle | Partly observed | Booking app `verification.md` scenarios 3a and 3b: a renewed hold, a restart, the first period passing, the old period's expiry delivered by the real local Queue and ignored, confirmation after the real deadline refused with 409 `hold_expired`, and a repeated command giving one effect. Its waitlist run did the same for a second timed lifecycle. | The stale expiry arriving after the restart, in one run. Wrangler's local Queue forgets delayed messages on restart, so the sweep delivered the release there. Platform Queue and cron delivery. |
| 12 | Generate a standalone app | Partly observed | Two apps generated outside this checkout at commit `569dd2b`, with and without `--with-auth`. Each passed its own `npm run check` (exit 0). The built web bundles contained no reference to Notes or the catalogue. The sign-in app served the shell and the problem 404 from one Worker origin, signed up, signed in, read its session and refused a sign-out without a CSRF token. The booking app is a third, earlier generation that built its own contracts. | A feature built in either of these two fresh apps, and an evidence file for them (the booking feature was built in an app generated from the earlier pin `ecd95e4`). |
| 13 | Use a preview | Unobserved | None. | A deployed or preview Worker with provisioned, isolated non-production bindings, and anything the local emulator cannot establish. |
| 14 | Improve Keel from experience | Partly observed | Two cycles. The first booking agent found that the lifecycle convention pointed at no code, and the timed-hold example and its check were added in one commit (`7cfdbd9`). A second agent then used `keel-backend-state` for a second timed lifecycle and found the gaps this release's later commits close. | A third, independent agent finding and applying the amended guidance on a different task. |
| 15 | Last-place race (paragraph under the first table) | Partly observed | Booking app scenario 1: two real accounts, one in a browser and one in the headless store client, pressed "Hold a place" at the same instant on a one-place event. One held, the other got 409 `event_full`, and D1 held one claim. The 12-at-once race on a three-place event is an integration test. | A real MCP client as the second racer, two browsers, and more than one trial live. |
| 16 | DS: clean catalogue and pilot builds | Partly observed | [design-system-cutover.md](../evidence/design-system-cutover.md): the catalogue's built CSS has no Tide and the pilot's has it; a bookmarked component opened directly; the drawer opened and closed by keyboard with focus returned to its trigger; the pilot sets Tide in its static HTML and has no overflow at 375 px. The pilot was also scanned in light and dark at desktop and phone widths (`docs/ds/service-desk-pilot.md`). | Light and dark in the catalogue, a nested density boundary, and a keyboard walk beyond the drawer. |
| 17 | DS: pilot through its fixture API | Partly observed | `docs/ds/service-desk-pilot.md`: filter and page server data, selection across pages, confirm once, retry a failed operation, reload and read the stored result, and open the chart's data disclosure at phone width, with the Service Desk workflow run in Chromium, Firefox and WebKit. | A record made during this release: `docs/ds/service-desk-pilot.md` came with the imported snapshot, the three-engine run was the milestone 1 agent's (reported, not re-run at release), and CI has not run because the branches are unpushed. Also a manual screen-reader session and a physical touch device. |
| 18 | DS: contributor | Partly observed | The layer, state-machine and index checks run in `npm run check`, and the state-conflict audit runs in three engines. | A contributor (human or agent) changing a public control by following `keel-ds-contribute`, and the trace from changed entry to browser example. |
| 19 | DS: Notes through the Worker | Partly observed | private-notes.md: the design system's fields and submit control from a real session, keyboard creation of a note, reopened after a restart, an excluded user shown nothing. The uncertain save there was retried over HTTP (curl) with the same command identity and gave one durable result. | The same retry through the design-system form in a browser, recorded (Playwright scripts did it during implementation, without a written result); a recorded run retaining the draft on a recoverable refusal (Playwright scripts did it during implementation, without a written result). Keyboard focus after choosing an attachment is now covered by a component test, not by a real-browser run. |
| 20 | DS: generated app and release | Partly observed | A generated app resolves `@keel/ds` subpaths from its pinned submodule and builds with the default theme (row 12). The booking app showed a labelled "Hold a place" control in a real browser. | The generated app's skill examples run from its own pinned checkout (they run from this repository's root install in `npm run check:examples`), light and dark, and focus and access recorded on a generated app's UI. |

### Counts

20 rows: 3 observed, 16 partly observed, 1 unobserved.

## What remains

- **A deployed environment.** No Worker, D1 database, R2 bucket, Queue, Durable Object or cron trigger on Cloudflare has been exercised. Row 13 needs an authorised non-production deployment, per-deployment and branch URLs recorded, and cleanup of that deployment's resources only.
- **Firefox and WebKit for Notes.** Only the design-system catalogue and the Service Desk pilot were run in all three engines. Every Notes observation ran in Chromium.
- **Platform behaviour the emulator can't show.** Real Queue delivery and delay, cron firing by itself, Durable Object eviction, a real network drop, real R2's checksum refusal text, and Better Auth password hashing under a Worker's CPU limit.
- **Real clients.** An MCP host rather than the SDK's client, and a person interviewed for row 1.
- **A third agent** reading the amended `keel-backend-state` guidance on a task of its own.
- **Publishing.** `npm run publish:skills` has not been run for release, and nothing has been uploaded to Skillfiles. The owner's authorisation is needed for both, and afterwards the root skill's `keel-commit` should resolve to the published commit and a fresh reader should land on the matching source. The Keel SHA belongs in the published copy, not in this file.
- **Merging** the four review branches in order. `keel/shared-notes` is the largest review (sharing, the notebook object, outbox, MCP with tokens and attachments, four migrations); consider reviewing it commit by commit. One branch 3 defect (attachment file-input focus) is fixed on branch 4 (`de68afd`).
- **Decisions for the owner, found by the final review and not changed:**
  - Test-only fault switches (`FAULT_*` variables in `.dev.vars`) are read in shipped Worker code paths (the events dispatcher, the notebook live path, attachments) and taught in `keel-events/delivery.md`. They are off unless set, but nothing refuses them outside a local run.
  - Sharing answers `404 not_a_user` for an unknown email, so any signed-in user (every user owns a personal notebook) can probe whether an address has an account.
  - Sign-in and sign-up rate limiting was not checked; Notes relies on Better Auth's defaults, which were not exercised.
  - The startup-order fix in `3c3eb2a` is covered by the existing recovery tests passing, but no test asserts that a brand-new object starts without the earlier error.
- **The decision log** for this run is [decisions.tsv](decisions.tsv), one row per decision with its evidence pointer. Some rows point at the session transcript or scratch files that are not in the repository.
- Known small defects are written in the evidence files' "Found while doing it" sections. The notebook object's startup recovery logging `no such table: revocation_in_progress` on a new object, reported in note-events.md, was fixed in `3c3eb2a` (recovery now runs after the object's migration).
