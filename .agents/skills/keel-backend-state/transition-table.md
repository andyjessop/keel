# A hold with a deadline

This is the worked lifecycle behind the convention, and the table is the first thing to write for any lifecycle of your own. It has four phases, four events and one rule about time. The runnable version is `keel:.agents/skills/keel-backend-state/examples/table.ts`, and `npm run check:examples` drives every row of it through the machine and through SQL. Read this file for what the rows mean and how they become code, and open the example for the code itself.

The example is product-neutral. A person takes a hold on something, and may renew it or confirm it before its deadline. If the deadline passes first, the hold is lost. Any product with a reservation, a cart, a lock or a lease has this shape.

## The table

Each row reads: the stored phase, the event that arrives, what must be true for the row to apply, what is stored afterwards and what the caller is told. "Granted" rows change the stored hold and raise its generation by one. Every other row changes nothing, including the refusals.

| Stored phase | Event | Guard | Stored afterwards | Caller is told |
| --- | --- | --- | --- | --- |
| none | hold | none | held, generation 1, deadline now + period | granted |
| none | renew or confirm | none | none | refused `no_hold` |
| none | expire | none | none | ignored |
| held | hold | now < deadline | unchanged | refused `already_held` |
| held | hold | now ≥ deadline | held, generation + 1, new deadline | granted (the lapsed hold is replaced) |
| held | renew | now < deadline | held, generation + 1, deadline now + period | granted |
| held | renew | now ≥ deadline | unchanged | refused `hold_expired` |
| held | confirm | now < deadline | confirmed, generation + 1, no deadline | granted |
| held | confirm | now ≥ deadline | unchanged | refused `hold_expired` |
| held | expire(g) | g equals the stored generation and now ≥ deadline | expired, generation + 1, deadline kept | granted (the hold is released) |
| held | expire(g) | g differs from the stored generation, or now < deadline | unchanged | ignored |
| confirmed | hold or renew | none | unchanged | refused `already_confirmed` |
| confirmed | confirm | none | unchanged | ignored (the same answer as before) |
| confirmed | expire | none | unchanged | ignored |
| expired | hold | none | held, generation + 1, deadline now + period | granted |
| expired | renew or confirm | none | unchanged | refused `hold_expired` |
| expired | expire | none | unchanged | ignored |

Three kinds of answer are worth keeping apart, because the caller reacts to each differently. A refusal is a business answer the user should see (`hold_expired`). An ignored event is not an error at all: a timer that arrives early, late or twice has done nothing wrong, and the delivery system should acknowledge it so it isn't retried. A granted event is the only one that writes.

The rows exactly on a boundary (`now` equal to the deadline) are in the example on purpose. A deadline has passed when `now >= deadline`, so the instant itself counts as expired. Decide that once, and every comparison in the machine and in SQL uses it.

## From a row to code

Each row exists three times, and each copy has one job.

**In the machine** (`keel:.agents/skills/keel-backend-state/examples/machine.ts`) a row is one entry under `on`: the state is the phase, the event name is the event, the guard is a named guard and the changes are named actions. The machine's job is to decide quickly and without touching anything which row applies, and to give the verdict the caller will be told. It reads no clock, because `now` is a field of the event. It never writes. It is rebuilt from the stored record on every call with `resolveState`, so a decision made by a restarted Worker is the same decision. The example's `decide(stored, event)` is the whole interface: a stored record (or `null`) and an event go in, and a verdict and the next record come out.

**In SQL** (`keel:.agents/skills/keel-backend-state/examples/store.ts`) a row is a guarded write. The machine decided from a copy of the record that another request may have changed a millisecond later, so the write has to say "only if the record is still what I based my decision on". Every statement therefore requires the generation the decision was made from, and restates the row's guard in the `WHERE`:

| Event | Statement | It matches only if |
| --- | --- | --- |
| hold | `INSERT ... ON CONFLICT (id) DO UPDATE ... WHERE` | there is no record, or the record is at the generation read and is expired, or held with `deadline <= now` |
| renew | `UPDATE ... WHERE` | generation as read, phase held, `deadline > now` |
| confirm | `UPDATE ... WHERE` | generation as read, phase held, `deadline > now` |
| expire | `UPDATE ... WHERE` | generation **named by the timer**, phase held, `deadline <= now` |

A statement that matches nothing changes nothing, and `changes > 0` (in D1, `meta.changes > 0`) says whether this caller won. That is how two requests that read the same record cannot both succeed: the first write raises the generation, so the second no longer matches. When the write loses, `execute` reads again and decides again from what is there now.

The schema holds the shapes the table never allows, as check constraints, so a bug elsewhere cannot store them: a held hold needs a deadline and a confirmed one has none. The Zod schema `holdRecord` checks the same thing on the way out of the database, before the machine sees it.

**In the table of tests** (`keel:.agents/skills/keel-backend-state/examples/check.ts`) a row is a case. The check gives each row's stored record and event to the machine and compares its verdict and next record with the row. It then seeds a table with the row's record and gives the event to the SQL alone, with no machine in front of it, and requires the write to happen exactly when the row says "granted" and the stored record to equal the row's next record. Two independent descriptions of the lifecycle that agree on every row is the point: neither can drift without a row failing.

## Why a generation

Every granted change raises `generation` by one, and a timer names the generation it was scheduled for. A hold is taken (generation 1) and a timer is scheduled for generation 1. The person renews (generation 2), and a second timer is scheduled for generation 2. Whichever order the two arrive in, however many times each is delivered, only the one that names the stored generation can release the hold. The first period's timer finds generation 2 and does nothing.

The deadline would stop most stale timers too, because a renewal moves the deadline into the future and a timer for the old period usually arrives before the new deadline. But a rule that works only because of timing is fragile. Consider a hold that was renewed and has itself lapsed by the time the first period's timer arrives: the clock says "release", and only the generation says "this timer isn't for this attempt". The release is probably still the right outcome, but it is done by the wrong timer, and anything tied to a timer (a notification, a metric, a reconciliation) is attributed to the wrong hold, and the right timer later finds nothing to do. The generation identifies the attempt, the deadline identifies the moment, and the write needs both. The example's row "held, expiry for an older generation, late" is exactly this case.

The same number does two other jobs for free. It is the "expected revision" a guarded write compares against, which does for a hold the job a note's `revision` does for a note (`../keel-storage/atomic-writes.md`). And it lets a client or a log say which version of a hold it saw.

## Time is an input, and the clock decides

Two decisions keep timers out of the correctness argument.

First, the machine takes `now` as part of every event, and the guarded write compares the same `now` to the stored deadline. A confirmation after the deadline is refused even if no timer has run and the stored phase still says `held`. Likewise `effectivePhase(record, now)` in `machine.ts` is what a reader shows: a held hold past its deadline is expired for every reader at once. If something else depends on the hold (a count of places left, say), derive it from the same rule and the same clock rather than from the stored phase, so it never waits for a timer.

Second, the timer is delivery, not decision. Its job is to make the stored phase catch up, so that a report, a notification or an event gets sent, and so that storage doesn't keep a lapsed hold forever. If a timer is lost, the stored record is late in saying `expired`, and nothing else is wrong. That is why the example has `sweep`, which finds held records past their deadline and delivers the expiry for the generation each is at now, and why the check loses a timer on purpose and shows the sweep repairing it.

Tests inject `now`. The only real clock in the system is the one in the Worker that calls `decide`, and it is passed in once at the entry (Notes passes `now` into its outbox and attachment sweeps the same way).

## What persists

The example stores three columns beside the identity: `phase`, `generation` and `deadline`. Those are the fields the machine reads and the fields the SQL guards compare, so they must be columns, not a blob. The library's own snapshot (`getPersistedSnapshot`) is the right thing to store when the machine has child actors, history states or invoked work whose state must be resumed. A hold has none of those, and rebuilding from three plain fields with `resolveState` is simpler, queryable (`sweep` filters on them) and survives an XState upgrade. If a lifecycle does need the snapshot, store it as JSON beside the columns the guards need, validate it with Zod when you read it, and test a round trip through the real storage in a fresh process.

The decision is made before any effect. In the example the effect is the write itself. When a transition must also send something (a CloudEvent, a notification), record the intent in the same commit as the transition, as `../keel-events/SKILL.md` does with the outbox, and send it afterwards with a key the receiver can deduplicate. A timer message is also an effect, and `timerFor` derives it from the record, so one that was never sent can be rebuilt.

## D1 or a Durable Object owns the hold

The table and the machine don't change. What changes is who serialises writers and what delivers the timer.

**D1** (what the example's SQL models). D1 accepts concurrent requests from many Worker instances, and a read followed by a write in JavaScript is not a transaction, so the guarded write is the only thing that serialises two requests. The example's statements are exactly what goes through Drizzle. Deliver timers with a Queue message sent after the commit with a delay (Queues limit how long a message can be delayed, so check the current maximum in the Queues documentation linked from `../keel-maintain/upstream.md`) plus a cron trigger that runs the sweep. The Queue is the fast path and the cron is the repair, as the attachment sweep and outbox dispatcher in Notes are.

**A Durable Object** is the better owner when many hold records need strict ordering against each other, or when the object already exists for another reason (live connections). One object handles one hold, or one group of holds, and storage calls inside it run without another request interleaving between a synchronous read and the write that follows. Use `ctx.storage.transactionSync` around read, decide and write so they commit together. Keep the generation guard anyway: it costs nothing, it is what makes the same SQL correct if the data later moves to D1, and it protects against an `await` added between read and write by a later change. Timers are simpler here, because an object has one alarm: after each granted change call `ctx.storage.setAlarm(deadline)`, which replaces the previous alarm, and in the `alarm()` handler deliver the expiry for the generation the object reads from storage. Alarms are delivered at least once and retried if the handler throws, so the handler must be as repeat-safe as the queue consumer would be, and the table already makes it so.

Either way, `../keel-storage/choose-an-owner.md` is where the choice of D1 or an object is made, from the invariants the product needs. The lifecycle doesn't make it.

## When a rule looks at other rows

The example's guards read only the one record. Real lifecycles often have a rule that counts other rows, and a second timed lifecycle is the usual way to meet one. Take an event with a fixed number of places, where a person can hold a place for a deadline and, when the event is full, join a waitlist whose members are each offered a freed place for their own deadline. Holds and offers are two lifecycles sharing one capacity. The table above still describes each lifecycle's own record; the points below cover what it cannot.

**The count lives inside the guarded write.** A rule such as "a place is free" is a subquery in the `WHERE` of the statement that makes the change (or in the `SELECT` of an `INSERT ... SELECT`), so the rule and the change commit together and two requests cannot both see the last place. The machine cannot own that rule, because it sees one record. Leave it to say what the record's own phase allows, and let the write enforce the count. Write the count once, as one function that produces the SQL fragment, and use it in every write and in the read that shows places left. Each kind of reservation counts only while its deadline is in the future, judged by the clock and not by the stored phase: an offer past its deadline stops using a place at that instant, whether or not a timer has marked it lapsed. That is the same rule as for a hold, and it is what lets a lost timer delay a notification without ever overselling.

**A later timer must not let someone jump the queue.** When a hold lapses, there is a gap between the place becoming free and the timer or sweep that offers it to the first person waiting. If a direct hold only checks that a place is free, a stranger can take it in that gap. So a direct hold requires `places in use + people still waiting < capacity`: everyone waiting already has a claim on the next free place, whether or not their offer has been made yet. The rule then holds however late the timer is, and the tests can show it by lapsing a hold, running no timer, and trying to hold.

**A transition that changes several rows is one batch.** Accepting an offer, for instance, writes the person's hold and marks their waitlist entry accepted, and both must happen or neither. Run it as one D1 batch in which each statement can match only if the one before it did, using the attempt-stamping in `../keel-storage/atomic-writes.md`: the hold insert is guarded by the offer being live, the entry update by a hold carrying this attempt's id existing, and the receipt is copied from the two rows this attempt wrote. D1 does not stop a batch when a statement matches nothing, so each statement has to make that true itself. Test it by breaking each guard in turn and watching a test fail.

**A receipt table of its own when the existing one points elsewhere.** A command receipt often holds the id of the thing it created. Joining and declining a waitlist create no hold, so a receipt row that insists on one does not fit. Give those commands a separate receipt table keyed by (actor, operation, command id) with the input hash, written in the same batch and only when that batch's change did something, as `notebook_command_receipt` does for membership commands in Notes. Accept's receipt can carry the hold's id and deadline, so a replay after the hold was confirmed still returns the original answer.

**Route the second kind of timer separately.** An offer's timer is a message that names the entry and its generation, and its handler is a different one from the hold's. Send it on its own queue with its own message schema, so the two consumers evolve apart and the existing messages do not change. Like a hold's expiry it is a self-addressed timer, not a fact other modules consume, so it is a queue message and not an event through the outbox. Whatever frees a place (a hold lapsing, an offer lapsing or declined) should call the same promotion afterwards, and promotion should be safe to run at any moment and as often as you like, because the sweep calls it for every event with someone waiting. Then a lost message delays an offer and nothing else, which is the property the clock-decides rule gave the hold.

**When the generation is load-bearing.** It matters when one record goes through several timed periods one after another: a hold renewed again and again has a timer for each period, and only the generation tells the first period's timer from the second's. It is not needed to identify the period when a record can only be timed once. A waitlist entry is offered once and the offer ends as accepted, declined or lapsed, never offered again. Its timer names its own entry, so it cannot touch another person's offer however late it arrives, and the status `offered` already says which period is running. Keeping a generation costs little, and it is what keeps a timer harmless if re-offers are added later. If you keep it, know that removing it from the SQL guard will probably go unnoticed by tests, since the status and deadline already catch the same cases. That redundancy is not a gap, but once one record can be timed twice, the generation stops being optional.

**Computed limits.** A promotion that offers "the first free-places people in the queue" computes its `LIMIT`. SQLite treats a negative `LIMIT` as no limit, so a full event with more holds than places would offer to everyone waiting. Wrap the number in `max(0, ...)` (`../keel-storage/atomic-writes.md`).

## What the example leaves to other skills

It is a decision and a guarded write, so it leaves out three things a real operation adds around it. Each has an owner.

- **Replay of a command.** A retried "renew" after a lost reply must return the original receipt. The receipt is written in the same batch as the guarded update and only when that update changed a row, using the attempt-stamping trick in `../keel-storage/atomic-writes.md`. Only successes are stored, so a refusal is judged afresh.
- **Telling the caller.** The verdict's refusal code becomes a Problem Details response through `../keel-errors/SKILL.md`, and a client-side phase (pending, refused, uncertain after a lost reply) lives in Redux through `../keel-state/SKILL.md`.
- **Facts others need.** If another module has to react when a hold is confirmed or released, publish a CloudEvent from the outbox in the same commit (`../keel-events/SKILL.md`). A timer addressed to the same module is a queue message, not an event.

## Adapting it

Keep the invariants and rename the nouns. A generation that rises on every granted change. Time passed in as `now`. A deadline that is `now >= deadline`. A timer that names the generation it belongs to. A refusal that writes nothing. One guarded write per event, restating the table's guard. Then add rows for what your lifecycle has that this one lacks, run them through both the machine and SQL, and break one guard on purpose to see the row that catches it fail (`examples/README.md` shows two).
