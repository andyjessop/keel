# Verification of the waitlist

Levels follow `keel-verify`. Nothing here was deployed. There is no web screen for the waitlist, so nothing was checked in a browser.

## 1. Gates

`npm run check` at the application root (lint with Biome and `keel-lint`, typecheck, tests, build of the web client and a dry-run build of the Worker): exit status 0 on the final files. Worker 238 tests in 12 files, contracts 19, web 7 unit and 27 store.

| Where | What | Tests |
| --- | --- | --- |
| `packages/contracts` | waitlist state, receipt, refusal and command shapes; no leak of another person | 19 |
| `apps/web` | unchanged tests, with the fixtures' event view given the new `waitlist` field | 7 unit, 27 store |
| `apps/worker`, pure | entry machine table (36 rows) and four stories | 40 |
| `apps/worker`, real in-memory D1 (level 2 of `keel-add-tests/worker-tests.md`) | the same 36 rows through the real operations; waitlist scenarios; handlers with a real clock; HTTP with real sessions; migrations | the rest |

The Worker's queue, cron and D1 are real only in the live run below; the integration tests use Wrangler's `getPlatformProxy` D1 and recording fakes for the two queues.

### Guards broken on purpose

Each edit was made, the tests run, the edit restored. The tests that failed are the evidence that the check can see the guard.

| Broken | Failed |
| --- | --- |
| Accept's claim insert ignores whether the offer is live | 1: "enforces the deadline in the write itself" |
| A direct hold ignores people waiting | 2: no direct hold on a place reserved for the queue (with and without the lapse timer) |
| Live offers do not use up places | 5 (two promotions both offer, oversell under concurrency, places-left, the expiry handler, the count) |
| Promotion offers to everyone waiting (the negative-`LIMIT` trap) | 14 |
| Join does not require a full event | 1 |
| Machine: a lapse ignores its generation | 3, all in the machine tests. The D1 rows still pass, because the SQL names the status and deadline; the machine and the SQL agree |
| Machine: deadline compared with `>` instead of `>=` | 2 (accept and decline at the deadline) |
| Decline's write ignores the deadline | 0 at first. The machine's check before the write stopped it, so the guard in the SQL was untested. A test with a clock that reads "live" for the check and "expired" for the write was added (as it already existed for accept). It then failed 1 |

## 2. Live run: headless against a real Worker

**Level reached: headless against a real local Worker, through the public HTTP API with real sign-ups and sessions. No browser. Deployed: no.**

Entry point: `node apps/worker/scripts/verify-waitlist-live.mjs` after `npm run build -w @booking/web`. It starts `wrangler dev` (the pinned 4.170.0) on a fresh private state directory with `--port 0`, applies the migrations from empty, seeds the events, sets `HOLD_PERIOD_MS=6000` and `OFFER_PERIOD_MS=6000` with `--var`, passes `--test-scheduled`, reads the origin from the `Ready on` line and stops the Worker by its process id and its children's. Real: the Worker, D1 (local emulation, persisted), both queues and their consumers, the sessions, Hono, and the Zod parsing. Not real: Cloudflare (queue delivery guarantees, clock skew, D1 write serialisation are as documented, not observed). Substituted: the Worker is started from `src/testing/entry.ts`, which is the real Worker plus one route under `/api/__test/` that puts a given timer message on the real offer queue. `wrangler.jsonc` does not name that file, so a deployed Worker has no such route.

Event `last-place` (one place). People, all real sign-ups: Holder, Ada, Grace, Hedy, Dan.

| Step | Expected | Observed |
| --- | --- | --- |
| Holder holds the place. Dan tries to hold | Dan is told the event is full | 200 with a deadline; Dan 409 `event_full` |
| Ada, Grace, Hedy join in that order | each is waiting, with 0, 1 and 2 ahead | each receipt `waiting`; their views read `ahead` 0, 1, 2 and `placesLeft` 0 |
| Ada joins again; Ada tries to hold directly | refused | 409 `already_joined`; 409 `on_waitlist` |
| The hold's deadline passes and the real queue delivers its expiry | the place frees and Ada, first in line, is offered it | log `hold_expiry_delivered ... "result":"released","offered":1` about 7 s after the hold (6 s period plus queue batch time); Ada's view is `offered` until 6 s later; Grace and Hedy still `waiting` |
| Grace tries to accept before being offered | refused | 409 `no_offer` |
| Ada does nothing; her offer timer is delivered by the real queue | her offer lapses and Grace is offered the place | log `offer_lapse_delivered ... "generation":2,"result":"lapsed"`; Ada `lapsed`, Grace `offered` with a new deadline, Hedy `waiting` with 0 ahead |
| Ada tries to accept | refused | 409 `offer_expired`; no claim for her |
| Grace accepts, then sends the same accept again | a hold, then the same answer | 200 `holding` with hold id and deadline; the repeat's body is identical |
| Ada's first offer timer (the same entry id and generation) is delivered again through the real queue | ignored, and nothing changes | log `offer_lapse_delivered ... "result":"ignored"`; Grace still `holding`; Hedy still `waiting` (not offered by the repeat) |
| The cron sweep run by hand (`/cdn-cgi/handler/scheduled`) while Grace holds | nothing to do | log `hold_expiry_sweep ... "released":0,"lapsed":0,"offered":0` |
| Rows read straight from D1 (read only) | Ada lapsed, Grace accepted, Hedy waiting; one live claim, Grace's | waitlist rows `lapsed`/`accepted`/`waiting`; claims `Grace held`, `Holder expired` |
| Grace's own offer timer, which was sent when she was offered, arrives at her old deadline | ignored, because she accepted | log `offer_lapse_delivered ... "result":"ignored"` |

20 checks, 0 contradicted. The full output of the final run is the script's own stdout. A first run had two checks contradicted, and both were mistakes in the script's timing, not in the Worker: it ran the sweep and read the rows after Grace's own 6-second hold had ended, so the sweep correctly released it and offered the place to Hedy. The script was reordered to look while Grace's hold was live.

### Not observed

- Deployed behaviour: real queue delivery guarantees and the platform's cron.
- The local queue forgets messages when the Worker stops, so "the offer timer arrives after a restart" was not observed. What the design relies on instead was: a lost timer is repaired by the sweep, tested with the lapse timer's scheduling failing and with only the first half of a lapse committed (`waitlist.integration.test.ts`, "the sweep repairs lost timers"; `queue.integration.test.ts`).
- The cron firing by itself on schedule. It was triggered by hand.
- Any web screen.
