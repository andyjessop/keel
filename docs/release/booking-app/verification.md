# Verification of the first slice

This records what was run and what was seen. Levels follow `keel-verify`: gates, store tests, headless against a real Worker, local end to end in a browser. Nothing here was deployed.

## 1. Gates

`npm run check` at the application root (lint with `keel-lint`, typecheck, tests, build of the web client and a dry-run build of the Worker) exited 0.

| Where | What | Result |
| --- | --- | --- |
| `packages/contracts` | shapes: states, no leak of another person, command shapes | 13 tests |
| `apps/web` unit | one component test: the real `App` drawing the event page against a fake server, checking labels | 7 tests |
| `apps/web` store tests | event page, list, hold, full, lost reply and key reuse, renew, confirm, expired, refresh, sign-out | 27 tests |
| `apps/worker` | machine table (26), the same table run through the real operations on a real local D1 (22), operations incl. concurrent holds (37), HTTP with real sessions, CSRF, origin, OpenAPI (8), config, migrations | 104 tests |

Each of these was seen to fail for the intended reason by breaking the behaviour on purpose and restoring it: capacity guard off by one (5 tests failed, including the last-place race), expired holds still counted (3 failed), expiry write without the generation and deadline guard (3 failed), receipt not tied to the attempt (1 failed), deadline compared with `>` instead of `>=` (3 machine rows failed), client always using a new command id (the lost-reply test failed), client without the double-click guard (that test failed), invalidation after a command switched off (the client tests timed out waiting for the refetch).

## 2. Live runs

Every run used a fresh private state directory, `wrangler dev --local` on a dynamic port (`--port 0`, the address read from the `Ready on` line), a fresh seed and migrations applied from empty, `HOLD_PERIOD_MS` set short with `--var`, and Wrangler's own registry directory. Each Worker was stopped by its process id (and its children's, found from it), never by name. The headless client is the app's real `createAppStore` with a real `fetch`, a cookie jar and an `Origin`, driven by `apps/web/scripts/verify-live.ts`.

Accounts are real sign-ups made through the app's own sign-up route (`correct-horse` is the local test password), so each has a real session cookie and CSRF token.

### Scenario 1: two accounts race for the last place

Event `last-place` (capacity 1). Worker on `127.0.0.1:50742`, hold period 10 minutes.

- Account A, "Ada Browser" (`ada-browser@example.test`): the built-in browser, signed up on the sign-up page, on `/events/last-place`.
- Account B, "Grace" (headless store client): signed up and on the same event. Both saw "Places left: 1" and "You don't have a place."
- A script in the browser page and the headless client both waited for the same instant, 2026-12-02T00:57:06.547Z, and each pressed "Hold a place" (browser: clicked the button; headless: dispatched `performEventAction`). Each action had its own command id.

| Expected | Observed |
| --- | --- |
| Exactly one holds | The browser account holds: the page shows "You are holding a place until 02:07", the `<time datetime>` is 2026-12-02T01:07:06.562Z, and the Confirm booking and Renew hold controls appear. The Worker read the browser's request at ...06.562 and the deadline is exactly ten minutes after. |
| The other is told the event is full | The headless account got HTTP 409 `event_full`, the store's action message was "This event is full.", and a refetch showed places left 0 and its own state `none`. |
| One row | After stopping the Worker, `claim` for `last-place` had one row, `held`, generation 1. |

This race is a single trial and either account could have won. What proves that two writers cannot both win is the integration test that fires 12 holds at once at an event with 3 places and counts exactly 3 (and the two-person variants), with the capacity guard seen to fail when weakened.

### Scenario 2: a lost reply, repeated after a restart

Event `pottery-night` (capacity 8), hold period 120 s. Accounts: "Ada" (acts) and "Observer" (only reads), both headless.

1. Both read: places left 8.
2. Ada pressed Hold. The client's `fetch` wrapper let the request reach the Worker, waited for the Worker's reply, and then threw instead of returning it, as if the reply never arrived. The Worker had committed hold `908fb999-...` expiring 00:52:47.591Z under command id `9c3b8480-...`. The store's action state became `uncertain`, with the message "We couldn't confirm that your place was held. Try again to finish it without taking a second place."
3. Observer refreshed: places left 7.
4. The Worker was stopped and started again on the same state, on another port.
5. Ada repeated the same attempt (the same store action; the store reused the command id kept in `uncertain`).

| Expected | Observed |
| --- | --- |
| Same attempt is the same command | Both requests carried `9c3b8480-...`. |
| The same hold comes back | The second answer was identical to the first, byte for byte: same `holdId`, same `expiresAt` 00:52:47.591Z. Ada's own state: holding until that time. |
| Places left dropped by exactly one, once | 8 before, 7 after the lost reply, 7 after the replay (Observer's view). |

### Scenario 3a: renewed, restarted, the old period passes, then confirm; a hold left to lapse

Event `book-club` (capacity 3), hold period 30 s. Accounts "Renewer" and "Lapser", headless. Both hold at t0. At t0+8 s Renewer renews (new deadline t0+38). The Worker was restarted on the same state at t0+10. After t0+32 s, past the first period, the overdue sweep was run by hand through Wrangler's `--test-scheduled` endpoint.

| Expected | Observed |
| --- | --- |
| The renewed hold survives the first period | Renewer still `holding` after the first period; places left 2 (only Lapser's place came back). |
| A hold left alone is released | The sweep logged `{"event":"hold_expiry_sweep","released":1}`. Lapser's state was `expired` and the places left were back up. The database row was `expired`, generation 2. |
| The renewed hold can be confirmed | Renewer's confirm answered 200 and the state became `booked`; the row was `confirmed`, generation 3, no deadline. |
| Confirming the lapsed hold is refused | Lapser's confirm answered 409 `hold_expired` and the store showed "Your hold expired." (state `expired`). |

The delayed queue messages did not survive the restart in this run (Wrangler's local queue is in memory), so the sweep was what delivered the release. That is the repair path working as designed.

### Scenario 3b: the old period's expiry message itself arriving after a renewal (no restart)

Same event and accounts, hold period 20 s. Renewer renewed at t0+6 s. At about t0+20 s the Worker's own queue delivered the two messages for the first period, and the Worker logged what each did:

- `{"event":"hold_expiry_delivered","claimId":"f011ba8e-...","generation":1,"result":"ignored"}` — the old period's expiry for the renewed hold. It changed nothing.
- `{"event":"hold_expiry_delivered","claimId":"e3342060-...","generation":1,"result":"released"}` — the lapsed hold, released through the queue path.

Then Renewer confirmed (200, `booked`) and Lapser's confirm was refused (409, "Your hold expired."), as above.

## 3. Not observed, and why

- Deployed behaviour: nothing was deployed. D1, the queue and cron ran as Wrangler's local emulations, so real queue delivery guarantees, clock skew between Worker instances and the platform's own D1 write serialisation are as documented, not observed.
- The race in a browser against a browser: one browser pane was available, so the second racer was the headless client.
- The browser was not used for the lost-reply, restart and expiry scenarios; those ran headless. The one page-level journey in a browser was sign-up, the event page, and hold.
- The browser's `keel.actions()` and `keel.state()` globals exist only in a development build. The browser was on the production build served by the Worker, so the store was not read that way.
- Presentation (light/dark, phone width) was not checked: the page uses design-system components and no theme work was done.
- A deployed sign-in provider, email verification and password reset are outside this release.
