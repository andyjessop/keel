# Waitlist for full events (Worker and contracts)

This is the plan and decision record for the waitlist. It follows the same shape as `first-slice.md`, and every decision names the Keel skill, rule or example that drove it. This release is the Worker and the shared contracts only. There is no web screen: the client's types and fixtures were updated so it still parses the events API, and nothing more.

## 1. Product promise (the approved request)

- When an event is full, a signed-in person can join its waitlist, at most once.
- Whenever a place becomes free (a hold expires or is released), the first person on the waitlist gets an **offer**: the place is reserved for them for the offer period (15 minutes in production, configurable and short in tests and local runs).
- They can **accept** the offer, which gives them a hold exactly like "Hold a place", or **decline** it. If they do neither, the offer **lapses** and the place is offered to the next person.
- A lapsed or declined offer can never be accepted later. An offer timer from an earlier offer must never cancel a newer one. Places are never oversold. Repeating the same accept after a lost reply returns the original result.

## 2. Assumptions recorded (no one to ask)

1. **At most once means for ever.** A person who declined or let an offer lapse is not back in the queue and cannot join again (`already_joined`). This is the plain reading of "at most once" and it is what makes "can never be accepted later" simple.
2. **"Full" means no place a person could take by holding.** A place reserved for someone waiting counts as taken (section 4). So joining is refused (`not_full`) only while "Hold a place" would succeed.
3. **Places left shown to people excludes places reserved for the queue.** `placesLeft` can be 0 while a place is technically free but promised.
4. **Release means expiry.** The app has no cancel command, so the only ways a place frees are a hold lapsing and an offer ending (declined or lapsed). Both start the same promotion.
5. **A person on the waitlist gets a place only by an offer.** Holding directly while waiting or holding an offer is refused (`on_waitlist`). Otherwise one person could hold twice or let their offer sit on a place.
6. **No leaving the waitlist** and no position shown beyond "how many are ahead". A person sees only their own entry.
7. **Declining or accepting a second time with a new command id is refused** (`offer_closed`). Only the same command id replays the original result.
8. **Offer timers are local-queue timers.** Wrangler's local queue forgets messages on restart. The cron sweep repairs that, as it does for holds (`docs/verification.md`).

## 3. Names and data model

The feature stays inside the `events` module in each runtime. The waitlist is another claim on the same event's places, so the capacity rule is one rule with one owner (K-18, `keel-modules`, `keel-plan-slice/architecture-decisions.md` "Begin with the data model").

| Fact | Owner | Notes |
| --- | --- | --- |
| `waitlist_entry(id, event_id, user_id, position, status, generation, offer_expires_at, attempt_id, ...)` | the `events` module | `UNIQUE(event_id, user_id)` is "at most once". `UNIQUE(event_id, position)` and `position = max + 1` inside the insert make the queue order. `status` is `waiting`, `offered`, `accepted`, `declined` or `lapsed`. Check constraint: `waiting` has no deadline, every other status has one. |
| `waitlist_receipt(actor_id, operation, command_id, input_hash, event_id, entry_id, result, claim_id, ...)` | the `events` module | The recorded outcome of each successful waitlist command. A table of its own because joining and declining have no claim to point at, the same reason Notes has `notebook_command_receipt` (`keel-storage/atomic-writes.md`, "Membership, in the same shape"). |
| `claim`, `command_receipt`, `event` | unchanged | Accepting an offer writes an ordinary `claim`. |

Migration `0001_waitlist.sql` adds the two tables and nothing else, so existing data is untouched. `migrations.integration.test.ts` applies `0000` alone, adds a booking, applies `0001` and checks the booking survived (`keel-storage` step 5).

The number of places **in use** is derived, never stored, as before: confirmed claims, plus held claims with `expires_at > now`, plus **offers** with `offer_expires_at > now`. An offer whose deadline has passed stops counting the instant the clock passes it, whether or not anything has marked it `lapsed`. This is the hold's rule applied to the second kind of reservation (`keel-backend-state/transition-table.md`, "Time is an input, and the clock decides"). One definition lives in `places.ts` and is used by the hold write, the join write, the offer write, the accept write and the read.

## 4. The waitlist-entry lifecycle (K-24)

The correct answer to accept, decline and a timer depends on what already happened to the entry, so it is a state machine, `apps/worker/src/modules/events/entry-machine.ts`, using XState 5's pure `transition`, written the way `keel-backend-state/examples/machine.ts` is: `setup()` with named guards and actions, `resolveState` from the stored record on every call, time in the event, one `decideEntry(record, event)` function.

| Stored | Event | Guard | Next | Told |
| --- | --- | --- | --- | --- |
| none | join | the write checks the event is full and the person has no live place | waiting(g1) | joined |
| any entry | join | | unchanged | refused `already_joined` |
| none or waiting | accept, decline | | unchanged | refused `no_offer` |
| waiting | offer | the write checks a place is free and this is the first waiter | offered(g+1), deadline now + period | offered |
| offered | accept | now < deadline | accepted(g+1) | a hold, as in `hold` |
| offered | accept | now >= deadline | unchanged | refused `offer_expired` |
| offered | decline | now < deadline | declined(g+1) | declined |
| offered | decline | now >= deadline | unchanged | refused `offer_expired` |
| offered(g) | lapse(g) | now >= deadline | lapsed(g+1) | place freed |
| offered(h) | lapse(g), g != h | | unchanged | ignored: a timer for another offer |
| offered(g) | lapse(g) | now < deadline | unchanged | ignored: early |
| accepted or declined | accept, decline | | unchanged | refused `offer_closed` |
| lapsed | accept, decline | | unchanged | refused `offer_expired` |
| accepted, declined, lapsed, waiting | lapse | | unchanged | ignored |
| anything but waiting | offer | | unchanged | ignored |

The full table, 36 rows, is data in `entry-cases.ts`. Following `keel-backend-state` step 6, every row runs through the machine (`entry-machine.test.ts`) and then through the real operations on a real in-memory D1 (`entry-machine.integration.test.ts`), and the two must agree. A boundary row sits exactly on the deadline (`>=`, so the instant itself is expired).

### What the machine cannot decide, and where it is decided

The example's guards only look at the one record. Two of this lifecycle's rules look at other rows, so the machine cannot own them:

- **Join** is allowed only when the event is full, and **offer** only when a place is free and the entry is first in line. Those are counts over the event's other claims and entries. They are guarded inside the single write that makes the change (`join-waitlist.ts`, `offers.ts`), as `hold-place.ts` does for the last place (`keel-storage/atomic-writes.md`, K-21; planning decision C, "Put a rule in a transaction"). The machine says only what the entry's own phase allows.
- **Accept** changes two rows, the entry and the claim, and must do both or neither. It is one D1 batch of three statements, each only able to match if the one before it did, using the attempt-stamping the receipts already use: the claim insert (only while the person's offer is live), the entry update (only if a claim carrying this attempt's id exists), the receipt (copied from the two rows this attempt wrote). `keel-backend-state/SKILL.md` says outright that the example has no cross-record effect; this is the part that was worked out here.

### One offer per entry, so what is the generation for?

An entry is offered once and its offer ends in one of three ways, so a timer for offer `(entry, generation)` could never find a *newer offer for the same person*. The generation is kept anyway, and the timer names it, because it costs nothing, it is how the table is written everywhere else, and it is what would keep a timer harmless if re-offers were ever allowed. What actually stops an earlier offer's timer from touching a later offer today is that **the message names its own entry**: the first waiter's timer carries the first waiter's entry id, so it cannot lapse the second waiter's offer however late it arrives. The tests deliver the first offer's timer after the second offer exists, repeatedly and after the second offer's own deadline, and compare the whole table before and after (`waitlist.integration.test.ts`, "ignores the first offer's timer when it arrives again"). In the SQL the guarded lapse also names status `offered`, which on its own already identifies the offer, so removing the generation from the SQL (not the machine) is not caught by any test. That is the redundancy, not a gap.

## 5. Where the places are protected

**Offers reserve places, and the queue has first claim on a free one.** A direct hold must not take a place that was freed for the queue, and the sweep or timer that makes the offer can be late. So the hold write requires `places in use + people waiting < capacity` (`placeForDirectHold` in `places.ts`). A person still waiting is a claim on the next free place whether or not the offer has been made yet. This is what keeps "never oversold" and "first in line" true when a timer is lost, rather than depending on a timer (K-24: timers are delivery, the clock decides). Test: a hold lapses, no timer runs, a stranger holds, and is told the event is full.

**Joining and holding cannot both be possible.** The join write and the hold write use the same count, from one place, so there is no moment when a person can both join the waitlist and hold directly.

**Accept re-checks capacity.** The accept's claim insert requires the bookings, live holds and *other people's* live offers to be under capacity. With one place per offer this always holds; it is there so that a bug in the offer write would refuse an accept rather than oversell. Test: accepts, direct holds and promotions fired together against a two-place event never use more than two.

**Promotion.** `promoteWaitlist(eventId)` is one `UPDATE` that offers the first `max(0, capacity - places in use)` waiting entries by `position`. Note `max(0, ...)`: SQLite treats a negative `LIMIT` as no limit, so without it a full event would offer to the whole queue (breaking this was the first thing tried, 14 tests fail). D1 runs one write at a time, so two promotions racing for one place offer it once.

## 6. How a freed place reaches the queue

Following `keel-backend-state` step 5 and `transition-table.md`: the clock decides, timers are delivery, and a sweep rebuilds what was lost.

| What frees the place | What starts the offer | Repair if that is lost |
| --- | --- | --- |
| a hold's deadline passes and its expiry message is delivered | the expiry consumer promotes the claim's event after delivering the expiry | the cron sweep promotes every event with someone waiting |
| an offer's deadline passes and its lapse message is delivered | `lapseOffer` promotes the event after lapsing | the sweep lapses overdue offers, then promotes |
| an offer is declined | `declineOffer` promotes the event after committing | the sweep |
| the Worker stops between a lapse and the next offer | nothing yet | the sweep (tested by committing only the first half) |

Each offer sends its own message `{ entryId, generation }` on a second queue, `booking-offer-lapse`, delayed by the offer period. It is a second queue, not a second message shape on the hold queue, so the two consumers and message schemas stay independent and the existing expiry messages are unchanged. An expiry or lapse is a self-addressed timer, not a fact other modules consume, so it is a queue message and not a CloudEvent through the outbox (K-22 does not apply, as in `first-slice.md` section 5).

## 7. Retry after a lost reply (K-21)

All three commands carry the `idempotency-key` and go through the same `commit` as the hold commands, now written once over a receipt table passed in (`commit.ts`). The receipt is written in the same batch as the change and only when that change wrote a row this attempt stamped. Accept's receipt is copied from both the entry and the claim, so a replay returns the same hold id and deadline even after the hold has been confirmed (`waitlist.integration.test.ts`, "returns the original result when the same accept is repeated"). The same key with another event is `command_id_reused`. Refusals are not stored and are judged afresh.

## 8. Contracts and endpoints

**Contracts** (`@booking/contracts/events`, files `waitlist.ts` and `api/waitlist-api.ts`, `keel-contracts/contract-layout.md`): `eventView` gains `waitlist`, a discriminated union (`none`, `waiting` with `ahead`, `offered` with a deadline, `accepted`, `declined`, `lapsed`) so no shape can say "waiting until 10:30" (decision A). `waitlistReceipt` is `waiting`, `declined`, or `holding`, the same shape as the hold receipt. Refusals are `waitlistRefusalCode`: `not_full`, `already_joined`, `already_held`, `already_booked`, `no_offer`, `offer_expired`, `offer_closed`, `command_id_reused`, `event_not_found`. The hold command gained one: `on_waitlist`. Nothing names another person; a test feeds the schema fields that would.

**HTTP** (Hono and OpenAPI, K-23, `keel-endpoints/worker-http.md`): `POST /api/events/{eventId}/waitlist/join`, `/waitlist/accept` and `/waitlist/decline`, with the same session, CSRF, same-origin and `idempotency-key` requirements as the hold routes, and 409 problem documents with the codes above.

**Config:** `OFFER_PERIOD_MS` (default 900000) is parsed with Zod at the Worker boundary and rejected if not an integer from 1 to 86400000 (K-17), like `HOLD_PERIOD_MS`.

## 9. Acceptance examples and the check that proves each

| Example | Level | Check |
| --- | --- | --- |
| Join a full event, once; refused when places are free; refused when already holding | Worker op on real D1 | `waitlist.integration.test.ts`, "joining a waitlist" |
| A freed place goes to the first waiter, not the second, one per place | op on D1, injected clock | "a place that becomes free" |
| A direct hold cannot take a place reserved for the queue, even with no timer | op on D1 | "is not taken by a direct hold" |
| Accept gives a hold like Hold a place, with its own expiry timer | op on D1 | "accepting an offer" |
| Lapsed or declined offers can never be accepted | op on D1 | "can never be accepted after ..." |
| The deadline is enforced in the write, not only in the check before it | op on D1 with a skewed clock | "enforces the deadline in the write itself" (accept and decline) |
| A stale timer, early, repeated, or for an accepted offer, changes nothing, and never touches the newer offer | op on D1 | "an offer that is not answered" |
| Never oversold under concurrent promote, accept and hold | op on D1 | "never lets accepts, direct holds and promotions together ..." |
| A lost accept reply returns the original result | op on D1, HTTP | "returns the original result", `app.integration.test.ts` |
| Lost timers are repaired | op on D1, handler with real clock | "the sweep repairs lost timers", `queue.integration.test.ts` |
| The whole story over the real Worker, queue and cron | live, local | `docs/waitlist-verification.md` |

Each guard was broken on purpose and the tests that caught it are listed in `docs/waitlist-verification.md`.

## 10. Not done

- No web screen or store code (out of scope for this release).
- No way to leave the waitlist, and no cancel for a hold or booking. If one is added, it frees a place the same way and calls `promoteWaitlist`.
- Offers are not announced to the person. They see them when they read the event. Telling them (email, push) would be a published event through the outbox (`keel-events`), and is the next step.
