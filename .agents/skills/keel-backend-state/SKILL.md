---
name: keel-backend-state
description: "Read this when a Keel server operation must remember what has already happened to decide what it may do next. Examples include a hold that expires, a job that can be cancelled, and a delayed reply that might belong to an earlier attempt. It helps you decide when the lifecycle merits an XState machine, which transitions are legal, what to persist, and how to resume after a Worker restart without repeating an effect. For pending or failed states that describe what the browser is showing, use keel-state."
---

# Model and recover a backend lifecycle

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Apply `when-to-model.md`. Enumerate phases, events, forbidden transitions and the identity of each attempt. Favour a state machine whenever a response depends on prior progress or a process must resume after interruption. A single atomic check-and-write can remain a domain function.
2. Write the transition table before the handlers. Use `transition-table.md`. Use XState v5 within the backend module. Map incoming commands, CloudEvents and validated persisted state into machine inputs.
3. Persist phase, context, version, deadline and generation with the domain owner. Reconstruct the machine on each invocation. If persisting an XState snapshot, validate its stored representation and exercise restoration in a fresh process. An in-memory actor cannot recover a lost Worker.
4. Calculate the transition before issuing external effects. Atomically persist state, version, replay outcome and outbox. Use an alarm, Queue or Workflow for durable execution as the interview requires. Record scheduling intent so an interrupted call can be repaired.
5. Exercise a stale timer, duplicate completion, crash after commit and restart before a deadline. Use fake time for narrow transition evidence and one real local running path for the PRD promise. A client showing these phases uses normal Redux.

For focus, controlled-value vetoes or a pending local clipboard write in a UI control, use `../keel-ds-state-machines/SKILL.md`. A DS reducer ends with the component. A persisted backend machine must recover after the Worker restarts.

## Status in this repository

No Keel code uses XState yet. This skill describes the convention (K-24), and it points at no file because no maintained example exists. When one is added to Notes, with the restart and stale-timer tests the steps above ask for, the same commit updates this skill to name it. Until then don't tell anyone Notes demonstrates a machine.

What Notes does have are two small lifecycles written as a guarded status column instead of a machine, and they show what the convention would replace if a lifecycle grew more phases or events. An attachment is `reserved`, then `ready`, or `expired`, with each step a guarded `UPDATE` that matches only the expected phase (`../keel-storage/atomic-writes.md`, "Bytes in R2"). An event outbox row is `pending`, then `sent` or `failed`, claimed under a lease (`../keel-events/delivery.md`). Each has one owner, a check constraint on the phase and a sweep that repairs an interrupted step, which are the same properties a machine must keep.

