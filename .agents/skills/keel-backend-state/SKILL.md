---
name: keel-backend-state
description: "Read this when a Keel server operation must remember what has already happened to decide what it may do next. Examples include a hold that expires, a job that can be cancelled, and a delayed reply that might belong to an earlier attempt. It helps you decide when the lifecycle merits an XState machine, which transitions are legal, what to persist, and how to resume after a Worker restart without repeating an effect. It points at an executable timed-hold example to copy from: a pure machine, a transition table and the guarded SQL write. For pending or failed states that describe what the browser is showing, use keel-state."
---

# Model and recover a backend lifecycle

Read `../keel/SKILL.md` for the application’s pinned conventions.

The convention (K-24) has one maintained example, and the steps below teach from it. It is a timed hold with phases, a generation, a deadline and renew, confirm and expire events, written so it names nothing from any product. Open `examples/` (`keel:.agents/skills/keel-backend-state/examples`) and read it beside this file:

| File | Holds |
| --- | --- |
| `examples/machine.ts` | The pure XState 5 machine, `decide(stored, event)` and the Zod shape of what is stored. |
| `examples/table.ts` | The transition table as data, one stored record, event and result per row. |
| `examples/store.ts` | The same table as guarded SQL, the read-decide-write loop, the timer to schedule and the sweep that repairs a lost one. |
| `examples/check.ts` | Every row through the machine and through SQL, plus restarts, a stale timer, a lost timer and two racing writers. |
| `examples/README.md` | How to run it, and two deliberate breakages to watch the check catch. |

`npm run check:examples` at the repository root runs it, and `npm run check` includes that step. It runs on real SQLite (`node:sqlite`), which is the engine D1 and a Durable Object's storage use. It does not run inside a Worker.

1. Apply `when-to-model.md`. Enumerate phases, events, forbidden transitions and the identity of each attempt. Favour a state machine whenever a response depends on prior progress or a process must resume after interruption. A single atomic check-and-write can remain a domain function.
2. Write the transition table before the handlers, as `examples/table.ts` does, and explain each row in `transition-table.md`. Each row is a stored phase, an event, a guard, what is stored afterwards and what the caller is told. Include the rows on a boundary (the instant of a deadline), the repeats, and a timer for an older attempt. Mark which answers are refusals the user should see, which events are merely ignored, and which are the only ones that write.
3. Write the machine as a pure function, in the shape of `examples/machine.ts`. Build it with `setup({ types, guards, actions })` so guards and actions are named and typed, and keep the verdict in the machine's context. Put time in the event (`now`), and put the generation a timer belongs to in the event too. Expose one function, `decide(stored, event)`: it rebuilds the state from the stored record with `resolveState`, runs `transition` and returns a verdict and the next record. Don't start an actor in a Worker. An actor is an in-memory process that a restart loses, while `transition` is a function that gives the same answer in any Worker.
4. Enforce the same table in the write. Persist phase, generation and deadline as columns beside the domain owner's row, and give each event one guarded statement that requires the generation the decision was based on and restates the row's guard in its `WHERE` (`examples/store.ts`; `transition-table.md` shows how each row becomes a statement). Put the shapes the table forbids into check constraints, and parse what you read with Zod before the machine sees it. Where a decision must survive replay, record the outcome in the same batch (`../keel-storage/atomic-writes.md`). Whether the owner is D1 or a Durable Object changes who serialises writers and what delivers timers, not the table (`transition-table.md`, "D1 or a Durable Object owns the hold").
5. Make the clock decide the deadline, inside the guarded write, and treat timers as delivery. A confirmation after the deadline is refused even if no timer has run. A timer, whether a delayed Queue message, a cron sweep or an alarm, only makes the stored phase catch up, so losing one delays that and nothing else. Name the generation in every timer, and give the lifecycle a sweep that can rebuild a timer that was never sent from the record (`timerFor` and `sweep` in the example).
6. Prove it the way the example does. Run every table row through the machine, then through the real storage engine with no machine in front of it, and require the two to agree. Add the stories a table can't tell: a restart between each step (rebuild everything from storage), a late timer for an older generation, a duplicate, a timer that never arrived, and two writers reading the same record. Then break one guard on purpose and see the row that should catch it fail. In a Worker, run the same rows against a real local D1 (`../keel-add-tests/worker-tests.md`), and use fake time for narrow transition evidence and one real local running path for the product promise (`../keel-verify/SKILL.md`). A client showing these phases uses normal Redux.

For focus, controlled-value vetoes or a pending local clipboard write in a UI control, use `../keel-ds-state-machines/SKILL.md`. A DS reducer ends with the component. A persisted backend machine must recover after the Worker restarts.

## What the example proves, and what it doesn't

The example proves the decision and the guarded write: that the machine and the SQL agree on every row, that nothing about a hold lives in memory between calls, and that a timer for an older attempt cannot release a hold that has moved on. It is checked on every `npm run check`, so it can't quietly stop working while a skill still teaches it.

It also looks at one record at a time. A rule that counts other rows, such as capacity shared between holds and a waitlist's offers, a transition that changes more than one row, or a second kind of timer, is covered in `transition-table.md`, "When a rule looks at other rows", including when `generation` is needed and when the status alone identifies the period.

It does not include a Worker, command receipts for replay, events or an outbox, a real queue or cron, or a Durable Object. Each has its owner: `../keel-storage/atomic-writes.md` for receipts and the attempt-stamping that stops a write that changed nothing leaving a success receipt, `../keel-events/SKILL.md` for the facts other modules need, and `../keel-verify/SKILL.md` for observing a real Worker, queue and cron, including how to drive them locally. Treat those as the next things to add around the decision, and say in your report which of them you exercised.

## Notes has no timed lifecycle

Nothing in Notes uses XState, and none of its lifecycles has a deadline. The example is why this skill can teach a machine and still be checked, and it is not a feature of any Keel app. Don't tell anyone Notes demonstrates a machine.

What Notes does have are two small lifecycles written as a guarded status column instead of a machine, and they show what the convention would replace if a lifecycle grew more phases or events. An attachment is `reserved`, then `ready`, or `expired`, with each step a guarded `UPDATE` that matches only the expected phase (`../keel-storage/atomic-writes.md`, "Bytes in R2"). An event outbox row is `pending`, then `sent` or `failed`, claimed under a lease (`../keel-events/delivery.md`). Each has one owner, a check constraint on the phase and a sweep that repairs an interrupted step (`keel:apps/notes/apps/worker/src/modules/attachments/reclaim.ts`), which are the same properties the example's machine must keep. When a lifecycle like these needs a refusal that depends on history, a repeat that must say the same thing, or a timer that can arrive for an earlier attempt, move it to the shape in `examples/`.
