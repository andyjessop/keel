# Evidence: share a notebook and recover a live connection

Milestone 3 exit observation, run on 1 December 2026 against commit `eddfde8` on `keel/shared-notes`. Everything ran locally; nothing was deployed.

## Environment

- Built client (`npm run build -w @keel-notes/web`) served with the API at one origin by `wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to <fresh dir>` (Wrangler 4.170.0), after `wrangler d1 migrations apply DB --local` applied both D1 migrations to empty storage. The Worker was `127.0.0.1:51135`, then restarted on the same state as `127.0.0.1:51224`.
- Three Playwright 1.65.1 Chromium contexts, each signing up through the real sign-up page: the owner (Olive), Mel (stays a member) and Xena (is removed). A recorder script wraps `WebSocket` in each page to log every snapshot's revision and note titles and how each socket closed.
- Real: workerd, local D1, the notebook's Durable Object with its own SQLite, Better Auth sessions, Hono routes, the Notes web client and real WebSockets. The owner opened the notebook by its id (`/notes?notebook=personal-…`), which is how a person's own notebook is watched live; the other two chose it in the switcher.
- "Offline" was Playwright's `context.setOffline`. A real drop was made with `routeWebSocket` in Mel's context, which closed the page's socket and refused every reconnect until released.
- Not mocked: nothing in the path. Only the connection drop in (2b) is simulated.

## Observations

Revisions are the notebook's `revision`, the one the list renders as "Live: notebook revision N".

| Actor | Action | Expected | Observed |
| --- | --- | --- | --- |
| Owner, Mel, Xena | Open the shared notebook | Same revision and notes | All three r5, "Charlie, Bravo, Alpha" |
| Owner | Archive "Charlie" | Everyone renders the new revision | All three r6, "Bravo, Alpha" |
| Mel | Go offline (`setOffline`); owner archives "Bravo" then "Alpha" | Mel is behind | Owner r8, empty list; Mel stays r6 with both notes until she is back |
| Mel | Back online | Converges | Mel r8, empty list. Chromium did not close her socket while offline: it held the frames, so she received r7 and r8 on the same socket |
| Mel | Socket closed under the page, reconnects refused; owner creates and archives "Echo" | Mel is behind | Owner r10; Mel stays r8; the route refused 3 reconnect attempts |
| Mel | Reconnects allowed | Converges with a full snapshot | Mel r10 on a new socket after one snapshot. She never saw r9 (Echo present), only the later state: full snapshots skip what she missed |
| All | Idle | Same revision | All three r11 ("Delta" created) |
| Owner | Press "Remove Xena" with Mel's and Xena's sockets open | Xena's socket closes 4003, her view clears | Xena's socket closed `4003 "access revoked"`. Her page went to `/notes`, shows "You no longer have access to that notebook. You're back in your own notes.", an empty list ("No notes yet") and no notebook switcher |
| Owner | Archive "Delta" after the removal | Mel receives it | Owner r13, Mel r13, both empty |
| Xena | Open a new socket to the notebook; `GET /api/notebooks/{id}/notes` | Refused | Socket closed `4003` after 0 frames; HTTP 404 |
| Worker | Stop by PID, restart on the same state, new port | Xena still refused | Xena's browser, signed in from the same cookie, opened the notebook's URL and landed on `/notes` with the notice; a raw socket closed `4003` after 0 frames; HTTP 404. Mel opened the notebook at r13, the owner's final revision |

Revisions each page received, in order (frames, not renders): owner `[11, 12, 13]` (the owner's page was reloaded before this point, which empties its log), Mel `[5, 6, 7, 8, 10, 11, 12, 13]`, Xena `[5, 6, 7, 8, 9, 10, 11]`. Xena's highest is r11, the last revision before her removal committed at r12; she received nothing at or after it. Mel received r12, the removal's own revision, and r13.

After the restart, the notebook object's own SQLite (read from its file) held one row in `revocation`: Xena's user id with `members_revision` 3, and `revocation_in_progress` was empty. D1 showed the notebook at `revision` 13 and `members_revision` 3.

A second pass of the same script through the Vite dev server (so that `keel.state()` and `keel.actions()` exist) gave the same revisions. Reading Xena's store afterwards showed the query cache holding `session`, `listNotebooks`, her own `listMembers` and `listNotes:` (her own notebook), and `keel.actions()` containing `notebookAccess/verify/pending`, `notebookAccess/lost`, `notebookAccess/verify/fulfilled`. The first pass of that run found the removed notebook's `listMembers` entry still cached for a minute, which the loss flow now clears (fixed in `eddfde8`, with a store test).

## Supporting evidence

- `npm run check` exit 0 at `eddfde8`: lint, typecheck, layer and state-machine checks, all tests and builds, and the skills check.
- `apps/notes/apps/worker/src/modules/notebooks/coordinator.test.ts` (Node, fake sockets, D1 and store; each step released by hand) covers the ordering: a notification arriving while a removal is in flight is delivered after it, the survivor receives the later edit, the removed member receives nothing after the removal started, a reconnect that races the revocation waits for it, a person added again is let back in, and a revocation cut short is finished or rolled back from D1. Mutating the coordinator (running tasks without the queue, not saving the mark, ignoring the saved revocation, not closing on finish, ignoring the member set, not resuming) made between one and four of the 19 tests of the coordinator and the real object fail each time.
- `apps/notes/apps/worker/src/notebook-object.integration.test.ts` runs the real Worker, D1 and Durable Object in workerd (Wrangler's `unstable_startWorker`) with real WebSockets: the first snapshot and a later one match D1's revision, a foreign Origin, no session, a stranger, a binary frame and an oversized frame are refused, a removal closes 4003 and keeps delivering to the survivor, a burst of 12 edits racing a removal leaves the removed member with only earlier revisions and the survivor on the last one, a restart keeps the revocation, and an object stopped halfway through a revocation is finished (D1 shows the removal) or rolled back (D1 shows nothing) when it wakes.
- `apps/notes/apps/worker/src/live-notifications.integration.test.ts` shows which writes tell the object and that a refusal doesn't.
- `apps/notes/apps/web/src/live-notebooks.store.test.ts` (store tests with the fake live client): first page and revision, a later snapshot, a stale one ignored, a malformed one dropped, a drop and reconnect, older pages over HTTP, 4003 and 4004 closes with and without the person still belonging, and sign-out closing the socket.

## Not observed

- A deployed environment, and a real Durable Object eviction. Local workerd did not evict an idle object in these runs, so the wake path that rechecks access from a socket's attachment was exercised only through a restart (which closes sockets) and through the injected cut-short revocation, not by an object hibernating with sockets attached.
- A lost notification. If the Worker dies between a commit and telling the object, open sockets keep their last snapshot until the next change or a refresh. The outbox of the next milestone is meant to close that gap; nothing here does.
- The owner's default view. A person's own notebook is read over HTTP unless it is selected by its id in the URL, so the owner's default `/notes` page does not update live. The owner observed here used the id URL.
- After a first load that fails, "Try again" fetches the list but does not start live updates (RTK Query adds the cache lifecycle once per entry).
- A real network drop. `setOffline` held frames instead of closing the socket, so the reconnect was exercised with Playwright closing the socket and refusing the retries, not by cutting the network.
- Firefox and WebKit.
