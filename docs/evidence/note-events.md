# Evidence: deliver a public note change through an outbox and a queue

Run on 2 December 2026 against commit `4991ccc` on `keel/shared-notes`. Everything ran locally; nothing was deployed.

The change: every note commit (create, rename, archive) writes a public CloudEvent to a transactional outbox in D1, in the same batch as the commit. A dispatcher sends outbox rows to a Cloudflare Queue. The Worker's own queue consumer writes one activity line per event, deduplicated, and hands the event to the notebook's Durable Object, which puts it in every current member's next snapshot as `lastEvent`. The Worker's after-commit notification to the object is kept as a fast path, and is no longer the only way a page hears of a change.

## Environment

- Built client (`npm run build -w @keel-notes/web`) served with the API at one origin by `wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to <fresh dir> --test-scheduled` (Wrangler 4.170.0), after `wrangler d1 migrations apply DB --local` applied all three D1 migrations to empty storage. The same state directory was used for three Worker runs, restarted between them (each stopped by PID).
- Two Playwright 1.65.1 Chromium contexts, Olive (owner, on plain `/notes`) and Mel (member, on `/notes?notebook=<Olive's notebook>`), each signing up or signing in through the real pages. A recorder wraps `WebSocket` in each page and logs every snapshot's revision and its `lastEvent`. Notes and shares were made through the UI; Mel's rename (the app has no rename screen) and her create in the second and third runs were `fetch` calls from inside her page, with her session cookie and CSRF token.
- Real: workerd, local D1, the notebook's Durable Object, a local Cloudflare Queue with the Worker's own consumer, the cron handler (invoked through Wrangler's `--test-scheduled` endpoint, not by waiting for a minute), Better Auth sessions, the Notes web client and real WebSockets. The cron sweep is the same `scheduled` function the trigger runs.
- The three failure switches are env vars in `apps/worker/.dev.vars` for these runs only (`.dev.vars` is not tracked; the original was restored afterwards and has no `FAULT_` line). They exist in the Worker code but do nothing unless set to `1`.

| Run | `.dev.vars` additions | Why |
| --- | --- | --- |
| 1 | `FAULT_CRASH_AFTER_SEND=1`, `EVENTS_LEASE_MS=3000` | The dispatcher stops after the first send of a row and before it marks the row sent; the claim lease is 3 s instead of 30 s |
| 2 | `FAULT_SKIP_LIVE_NOTIFY=1` | The after-commit notification to the object is off, so only the queue can tell it |
| 3 | `FAULT_SKIP_LIVE_NOTIFY=1`, `FAULT_SKIP_AFTER_COMMIT_DISPATCH=1` | Also no after-commit dispatch: the outbox row is stranded, as if the Worker had died right after committing |

## Observations

### Run 1: the dispatcher stops after sending, and the event is delivered twice

| Actor | Action | Expected | Observed |
| --- | --- | --- | --- |
| Olive | Sign up, create "Alpha" in the UI | A created event is committed and applied | The activity panel showed "Olive created “Alpha”" 1290 ms after the script began creating the note (that includes loading the new-note page), with no reload |
| Worker | Look at the outbox after the dispatcher's injected stop | The row is sent and still pending, claimed once | `event_outbox`: status `pending`, `attempts` 1, `claimed_until` set. `activity_event`: one row. `processed_event`: (`activity`, that event id) with `repeats` 0. The queue had delivered it once (Wrangler logged `QUEUE keel-notes-events 1/1`) |
| Worker | After the 3 s lease, invoke the cron handler | The row is sent again; the consumer recognises it | Status `sent`, `attempts` 2, `claimed_until` null. A second `QUEUE ... 1/1` was logged. `processed_event.repeats` became 1. `activity_event` still held one row for the id |
| Olive | Reload | One line | One line: "Olive created “Alpha”" |
| Olive, Mel | Olive shares the notebook with Mel in the UI; Mel opens it | Mel sees the notebook and the line | Mel at "Live: notebook revision 2" with the Alpha line |
| Olive | Create "Bravo" in the UI | Mel's browser receives the event the outbox holds | Outbox row for Bravo: id `bef62b3f-…db37`, notebook revision 3. The snapshot Mel's page received: revision 3, `lastEvent.id` `bef62b3f-…db37`, type `dev.keel.notes.created.v1`. Mel's panel showed "Olive created “Bravo”" above Alpha. The stored payload is the CloudEvent `{"specversion":"1.0","id":"bef62b3f-…","source":"urn:keel:notes","type":"dev.keel.notes.created.v1","subject":…,"time":…,"datacontenttype":"application/json","data":{"notebookId":"personal-…","notebookRevision":3,"title":"Bravo"}}` |

The share was notebook revision 2 and has no event, so the events were revisions 1 and 3. The activity consumer applied Bravo at once: it reads the outbox rather than counting, so the missing revision is not a gap.

### Run 2: the after-commit notification is off, and the event still arrives

| Actor | Action | Expected | Observed |
| --- | --- | --- | --- |
| Olive, Mel | Both pages open and live | Same revision | Both "Live: notebook revision 3" |
| Mel | Rename "Alpha" (request from her page) | Olive's page receives the event | Receipt event id `63881372-…e39e`. The outbox row was already `sent` when read straight after the response. Olive's page received revision 4 with `lastEvent.id` `63881372-…e39e`, type `dev.keel.notes.renamed.v1`, 1097 ms after Mel's request |
| Olive's page | Look at the frames received | No event-less frame at revision 4 | Frames since both pages were live: revision 3 (Bravo's event), then revision 4 (the rename's event). With the fast path on, a page first receives the new revision with no event and then the same revision with it: a probe on run 1's Worker, a fresh account saving its first note, received revision 1 with `lastEvent` null and about a second later revision 1 with the event. Run 2's page never had the event-less frame |
| Olive's page | Compare the received event with the stored one | Equal, field for field | Equal. `data`: `notebookId` `personal-…`, `notebookRevision` 4, `title` "Alpha (renamed by Mel)" |
| Olive, Mel | Read the activity panel | One new line | Olive: "Mel renamed “Alpha (renamed by Mel)”" above the two earlier lines. Mel's page received the same event id. One `activity_event` row for the id |

### Run 3: the row is stranded, and the cron sweep delivers it

| Actor | Action | Expected | Observed |
| --- | --- | --- | --- |
| Mel | Create "Delta" in the shared notebook | Committed, not yet sent | Receipt event id `b764cee1-…bed`. Outbox row: `pending`, `attempts` 0, notebook revision 5 |
| Olive's page | Wait 5 s | Unchanged | Still "Live: notebook revision 4"; no frame carrying the event; the activity panel had three lines; the outbox row still `pending`, `attempts` 0 |
| Worker | Invoke the cron handler | The row is sent and delivered | Status `sent`, `attempts` 1. Olive's page received revision 5 with `lastEvent.id` `b764cee1-…bed` (6127 ms after Mel's request, which includes the 5 s wait). Panel: "Mel created “Delta”" on top. Mel's page received the same id. One `activity_event` row |

## Supporting evidence

- `npm run check` exit 0 at `4991ccc`: lint, typecheck, layer and state-machine checks, every test and build, and `check:skills` (33 skills, 0 problems). Worker 129 tests in 13 files, web 84 store tests and 25 component tests, contracts 29.
- `apps/notes/apps/worker/src/outbox.integration.test.ts` (real D1 in workerd through Wrangler's platform proxy, a recording queue): an outbox row for create, rename and archive carrying the receipt's event id and the notebook's revision, no body, email or actor in the payload and the actor on the row; no row for a stale revision, a stranger, a note in a notebook the caller isn't in, a replay, a reused key, or an archived note; one row when two requests race on one key; a membership change leaves a hole in the event revisions; the database refuses two events for one revision. The consumer: activity and a live hand-off for an event, one row and a counted repeat for a duplicate, resynchronisation when the third event arrives first and no change when the first two arrive later, order however events arrive, a malformed body and a forged id quarantined and acknowledged without blocking the next delivery, a revision that disagrees with the outbox quarantined, a transient failure retried with the activity effect already committed and not repeated, and quarantine after `MAX_DELIVERIES`; the activity route is for members only.
- `dispatcher.integration.test.ts` (same setup, a clock the test moves): rows are sent and then marked, a refused send leaves a pending row with its error and a later attempt time, a batch is bounded, a crash between send and mark is followed by a second send only after the lease, and a row gives up as `failed` after `MAX_ATTEMPTS` and is not sent again.
- `note-events.integration.test.ts` (the real Worker, a real local queue with its consumer, Durable Object, D1 and WebSockets in workerd, started by Wrangler's `unstable_startWorker`): a member's open socket receives the event with the outbox row's id and payload, and both members read the line; a malformed body and a plain string put on the real queue are quarantined, and the next real event is applied; the same event put on the queue twice adds no line and is counted; a removed member's socket is closed with 4003 and receives nothing after the removal, the survivor receives the event, a repeat delivery of it after the removal still sends her nothing, and her activity request is refused (404); with the fast path and the after-commit dispatch both off the row waits, the page does not move, and the sweep delivers it through the queue; a later event delivered first brings the feed up to date in order, earlier ones arriving late add nothing and the page keeps the newest event; a dispatcher stopped after its send is followed by a second delivery, one activity line and the event on the page.
- `coordinator.test.ts` (fake sockets, D1 and store): an event is sent even when the fast path already sent the same revision without it, a repeat is a no-op, the queue path alone works, and an event is never sent to a person removed before it.
- Web store tests (`activity.store.test.ts`): the latest event is stored exactly as sent and replaced by a later one, a snapshot at the same revision that adds the event is applied, an older snapshot's event is ignored, a snapshot whose event carries a private field is dropped whole, each notebook keeps its own, the activity is fetched and refetched until it holds the line for the new event, a failed load shows in its own state and not in the notes, a 404 clears it with the notebook, and sign-out clears it.
- Mutation checks, each reverted afterwards: removing the outbox guard failed the "no row for a refusal" test; removing the duplicate check and removing the resynchronisation each failed the consumer tests; marking a row sent before the send failed four dispatcher tests; ignoring the event revision in the coordinator failed its test.

## Not observed

- A deployed environment, deployed Cloudflare Queues (local Queues have no real delay, ordering or retry timing), and real Durable Object eviction.
- A real Worker death between the commit and the notification. Run 2 and 3 switch the fast path and the dispatch off with a variable, which is the state a dead Worker leaves; they do not kill a process mid-request. Run 1's stop after the send is also injected.
- A quarantined delivery in the live browser runs. Quarantine, a gap and a delivery after a removal are covered by the integration tests only. The removed-member case was not repeated by hand in a browser.
- Redelivery of a quarantined event, and an operator tool to do it: the delivery notes describe the SQL, nothing automates it.
- Firefox and WebKit, and the browser console, which these scripts did not read.
- The `FAULT_*` switches are the Worker's code, not test doubles: a deployment that set one would break its own pipeline, so none must be set outside `.dev.vars` and tests.

## Found while doing it

- A brand-new notebook object logs `live: recovery failed Error: no such table: revocation_in_progress` the first time it is created. The object's constructor starts its startup recovery before its own migration has run; the error is caught and logged, and nothing is lost because a new object has nothing to recover. I did not touch that code and did not check whether it predates this work. It is worth fixing separately by running the recovery after the migration.
- The new-note screen opens the saved note, not the list, so the activity panel (on the list) is not on screen straight after saving. The scripts clicked back to "All notes", as a person would.
