# First slice: holding and booking a place

This is the plan and the decision record for the first release. The product owner's answers are the PRD (section 1). Everything else is a decision made while planning, with the Keel rule or skill that drove it. Where an assumption was needed it is listed in section 8.

## 1. Product promise (the approved PRD)

Signed-in people book a place at small events.

- An event has a name and a fixed number of places. Events come from a seed script. There is no editing UI.
- There are real local accounts (email and password), so two genuine people can race.
- Booking is two steps. **Hold a place** reserves one place for that person for a hold period (10 minutes in production, configurable and short in tests and local runs). During the hold the person can **Renew hold** (restart the period) or **Confirm booking** (make it permanent). If the period passes without confirmation the place is released and the person sees "Your hold expired". A person holds or books at most one place per event.
- When two people try to hold the last place at once, exactly one gets it and the other sees "This event is full". Places are never oversold, including across holds that expire and are retaken.
- Repeating the same attempt after a lost reply returns the original result and never makes a second hold or booking.
- A late expiry for an earlier hold must never release a hold that has since been renewed. Confirming after the hold has actually expired is refused.
- The event page shows the event name, places left and the person's own state (none, holding until HH:MM, booked), with a labelled control for the action. Places left update when the person refreshes. People see only their own hold or booking, never who else booked.

## 2. Names

One feature name, `events`, in all three workspaces: `apps/web/src/modules/events`, `packages/contracts/src/events` (imported as `@booking/contracts/events`) and `apps/worker/src/modules/events`. The business nouns are *event*, *place*, *hold*, *booking*. A person's claim on one place at one event is called a **claim** in storage. A claim is either `held`, `confirmed` or `expired`.

## 3. Data model

| Fact | Owner | Notes |
| --- | --- | --- |
| `event(id, name, capacity)` | the `events` module, written only by the seed script | `capacity` is the fixed number of places. |
| `claim(id, event_id, user_id, status, generation, expires_at, attempt_id, ...)` | the `events` module | At most one row per (event, person): `UNIQUE(event_id, user_id)`. `status` is `held`, `confirmed` or `expired`. `generation` rises by one on every transition. `expires_at` is a UTC millisecond instant, set while `held`, null once `confirmed`. |
| `command_receipt(user_id, operation, command_id, input_hash, claim_id, generation, status, expires_at)` | the `events` module | Primary key (person, operation, command id). The recorded outcome of each *successful* command. |
| users and sessions | `session` module (Better Auth over D1) | The actor is `{ userId, name }`, resolved from the session cookie only. |

Places left is **derived, never stored**: `capacity - count(claims that count)`, where a claim counts if it is `confirmed`, or `held` with `expires_at > now`. A claim whose deadline has passed stops counting the moment the clock passes it, whether or not any sweep has run. That is the key decision for "never oversold across expiry": capacity does not depend on a timer firing.

The person's own state is derived from their one claim row: no row is `none`; `held` and `expires_at > now` is `holding`; `confirmed` is `booked`; `expired`, or `held` with `expires_at <= now`, is `expired`.

## 4. Where the hold and the place count live, and why

**D1, one table, one guarded write.** The rule that must never break is "confirmed plus live holds never exceed capacity for an event", and the facts it spans are one event's claim rows. That is a rule over rows in a single database, so the owner is D1 with the rule enforced inside the write itself, as the planning skill's candidate table and `keel-storage/atomic-writes.md` prescribe for a last-seat claim.

The hold is a guarded `INSERT ... SELECT ... ON CONFLICT DO UPDATE` that inserts (or revives the person's own expired row) only when the count of counting claims is below capacity. D1 runs one write batch at a time, so two requests for the last place cannot both observe a free place. The loser's statement affects no row, writes no receipt and the operation reports `event_full`.

Candidates considered:

| Candidate | Verdict |
| --- | --- |
| **D1 with a guarded write** (chosen) | Satisfies every hard requirement. One transactional boundary per write, no second copy of the count, reads of "my state" and "places left" come from the same rows. |
| A SQLite Durable Object per event | Also satisfies the requirements, and would order a hot event's writes and carry timers (alarms). It adds a second storage boundary and a second owner of the same facts for no promise the PRD makes (no live updates, "small events"). Revisit if one event's claim latency becomes a problem or live updates are required. |
| A stored `places_left` counter | Rejected. A second copy of the count that an expiry sweep must keep right; a missed or late decrement oversells or undersells. |

## 5. The hold lifecycle (K-24)

Because the correct response to a command depends on what already happened (a confirmation before the deadline, after it, a repeat, a late expiry for an older hold), the lifecycle is modelled as a state machine, in `apps/worker/src/modules/events/machine.ts`, using XState 5's pure `transition`.

| State | Event | Guard | Next | Public consequence |
| --- | --- | --- | --- | --- |
| none | hold | capacity (checked by the write) | held(g+1) | the person holds until now + period |
| expired | hold | capacity (checked by the write) | held(g+1) | as above |
| held | hold | deadline not passed | held (unchanged) | refused `already_held` |
| held | hold | deadline passed | held(g+1) | the old hold lapsed; treated as expired, so a new hold is allowed if there is room |
| confirmed | hold | | confirmed | refused `already_booked` |
| held | renew | now < deadline | held(g+1), deadline = now + period | renewed |
| held | renew | now >= deadline | expired | refused `hold_expired` |
| none | renew / confirm | | none | refused `no_hold` |
| expired | renew / confirm | | expired | refused `hold_expired` |
| held | confirm | now < deadline | confirmed(g+1) | booked |
| held | confirm | now >= deadline | expired | refused `hold_expired` |
| confirmed | confirm | | confirmed | already booked: success, no change |
| confirmed | renew | | confirmed | refused `already_booked` |
| held(g) | expire(g) | now >= deadline | expired(g+1) | place released |
| held(g) | expire(g) | now < deadline | held(g) | ignored (early wake) |
| held(h), h != g | expire(g) | | unchanged | ignored: a late expiry for an older hold |
| confirmed / expired / none | expire | | unchanged | ignored |

The machine decides what is legal and which refusal to report. **The database enforces it**: each transition is a single guarded `UPDATE` whose `WHERE` names the same status, deadline and (for expiry) generation, so that if two things race, only one write matches. A table-driven test runs the same cases through the machine and through the real operations on D1 and asserts they agree, so the two descriptions cannot drift.

Time is passed into every transition (`deps.now()`), never read inside the rules. Deadlines are compared as UTC milliseconds with `now >= expires_at` meaning expired, so equality is expired.

### Why a generation, and what an expiry is

Every transition bumps `generation`. An *expiry* is the command `expire(claimId, generation)`. It only applies if the claim is still `held` at exactly that generation and the deadline has passed. Renewing bumps the generation, so the expiry that was scheduled for the previous period names a generation that no longer exists and is ignored. This is how "a late expiry never releases a renewed hold" is guaranteed regardless of delivery order or duplication.

Expiry is delivered two ways, both calling the same operation:

1. **A delayed Queue message** `{ claimId, generation }` is sent after each hold or renewal commits, with a delay equal to the hold period. This is the fast path. It is best-effort: if the send fails or the message is lost (for example local queue state not surviving a restart) nothing is wrong, because correctness never depends on it.
2. **A cron sweep** (every minute) finds `held` claims past their deadline and delivers `expire(claimId, currentGeneration)` for each. This is the repair path and what makes the stored `expired` status appear without any request touching the claim.

Neither is needed for correctness of capacity (derived from the clock) or of confirm and renew (they check the deadline themselves). They exist so that the persisted state eventually says `expired`. This follows `keel-backend-state` step 4 ("Record scheduling intent so an interrupted call can be repaired"): the intent is the row itself, and the sweep reads it.

An expiry is a self-addressed timer, not a fact other modules react to, so it is a Queue message and not a CloudEvent through the outbox (K-22 does not apply). No other module consumes a booking event in this release.

## 6. Races, retries, restart: how each is handled

**Last place race.** One guarded write per request (section 4). Exactly one of two simultaneous requests inserts a claim; the other's write changes nothing, writes no receipt, and the operation reads the current state and answers `event_full`. Proved by an integration test that fires two holds concurrently against a real D1, and live with two real accounts.

**Never oversold across expiry.** Expired holds stop counting because of the clock, not because a sweep ran. When a person whose hold lapsed tries to confirm it is refused (`hold_expired`) and, if they hold again, they compete for room like anyone else. Test: capacity 1, A holds, time passes, B holds and wins, A's confirm is refused, A's new hold is `event_full`, B confirms.

**One place per person per event.** `UNIQUE(event_id, user_id)` plus the machine's `already_held` / `already_booked` refusals. A person's second hold with a *new* command id is refused; it never creates a second row.

**Retry after a lost reply (K-21).** Every mutation carries an `idempotency-key` (the command id). The write batch has two statements: the guarded claim change, which stamps the row with this attempt's id, and a receipt `INSERT ... SELECT` that copies from the claim row only where the row carries this attempt's id (so a write that changed nothing cannot leave a success receipt). The receipt's primary key is (person, operation, command id). The operation looks for a receipt before the write and again after it. The same key with the same input returns the receipt, which is the original result (same hold id, same expiry), and does not touch the claim again. The same key with different input is `command_id_reused`. Only successes are stored, so a refusal such as `event_full` is judged afresh on retry. Receipts are kept for ever for now.

**Server restart.** All state is in D1 (the claim, its deadline, its generation and the receipts). Nothing is held in the Worker's memory, so a restart loses nothing. A lost queue message is repaired by the sweep (the local Wrangler queue is in memory, so a restart does lose them; see `docs/verification.md`). Proved live by restarting the Worker on the same persisted state between the original request and its replay, and between a renewal and the arrival of the old period's expiry.

**Clock.** The Worker's clock is the only authority for deadlines (passed in as `deps.now`). Deployed, many Worker instances share a clock with small skew; that skew is bounded by the platform and only affects the exact second a hold lapses. Tests inject a clock.

## 7. Contracts, endpoints, client

**Contracts** (`@booking/contracts/events`): `eventView` (id, name, capacity, placesLeft, `mine`), where `mine` is a discriminated union `none | holding(expiresAt) | booked | expired`, so the public shape cannot describe an impossible combination (Decision A). Commands carry the event id in the path and a command id in the `idempotency-key` header. The receipt is `{ claimId, eventId, status: "holding" | "booked", expiresAt | null, commandId }`. Public refusals: `event_not_found` (404), `event_full`, `already_held`, `already_booked`, `hold_expired`, `no_hold`, `command_id_reused` (409). Nothing in any public shape names another person.

**HTTP (Hono + OpenAPI, K-23):** `GET /api/events`, `GET /api/events/{eventId}`, `POST /api/events/{eventId}/hold`, `/renew`, `/confirm`. Unsafe requests need the session cookie, `x-csrf-token`, same-origin `Origin` and `idempotency-key`. Event reads are available to any signed-in person; nobody can read another person's claim because the view is built from the actor's own claim row only.

**Client:** `events` route (`/`, the list) and `event` route (`/events/:eventId`), both requiring a session. The event route's requirement is the authorised detail lookup, so a deep link to an unknown event is `not-found` (K-09). The module's slice `eventAction` keeps the one in-flight or uncertain action per event with its command id, so a click is one intent, a lost reply is retried with the same key, and a definite refusal is a new intent (K-15, `keel-endpoints/mutations.md`). After any outcome, success or refusal, the event is refetched, so the person sees the truth. The page has a **Refresh** button.

**Config:** `HOLD_PERIOD_MS` (default 600000, ten minutes) is parsed with Zod at the Worker boundary and rejected if not a positive integer (K-17).

## 8. Assumptions recorded (no one to ask)

1. Every signed-in person may see every event and its places left. There is no private or invite-only event.
2. A **new** hold command while the person already holds an unexpired place is refused (`already_held`), not treated as a renewal. A repeated `confirm` on an already-confirmed booking succeeds with no change.
3. Renewing is allowed only before the deadline. After it, the person holds again and competes for room.
4. The receipt returned on a replay is the original outcome as recorded, not the claim's state now. The client always follows a mutation with a read of the event.
5. The events list is capped at 50 events ordered by name then id. The seed creates a handful. A cursor is the revisit trigger when events are created by users.
6. "HH:MM" is the browser's local time, 24-hour. The exact instant is in the `<time datetime>` attribute and in the store.
7. Sign-up needs a name, an email and a password of at least 8 characters, as in the framework's session module.
8. No CloudEvents are published in this release; the only asynchronous hand-off is the self-addressed expiry timer.

## 9. Acceptance examples and the check that proves each

| Example | Entry | Check |
| --- | --- | --- |
| Two people race for the last place; one holds, one is told the event is full | HTTP, two real sessions | Worker integration test (concurrent), store tests for the message, live run with browser + headless client |
| Same hold command repeated returns the same hold, places left drops once | HTTP | Worker integration test; live run with restart between |
| Renewed hold survives the old period's expiry; confirm succeeds | operation + HTTP | machine table test, operation test with stale generation, live run |
| Unconfirmed hold expires; the person is told; confirm refused | operation + HTTP | operation test with injected clock, live run |
| Capacity not oversold across expire and retake | operation | integration test |
| One place per person per event | operation | integration test |
| Page shows name, places left, own state, labelled control | store + component | store tests, one component test, browser |
| Refusals show "This event is full" / "Your hold expired" | store | store tests asserting user copy |
| Lost reply on the client reuses the same key | store | store test |
| Unknown event is "not found" | store | store test |
| People never see who else booked | contracts + HTTP | contract test that no public shape carries a person; HTTP test that one person's response has no other identity |

## 10. Order of work (vertical slices)

1. Foundation required by the first outcome: session (copied from the Notes example), D1, migrations, test harnesses. The first outcome that needs it is *hold a place*.
2. Slice A: hold a place and see it, end to end (contract, schema, operation, route, endpoint, store, page), including the last-place race and replay.
3. Slice B: confirm, renew, expiry, in the same layers.
4. Live verification against a running Worker, written into `docs/verification.md`.
