---
name: keel-events
description: "Read this when a Keel module has committed a change and another module or client needs to learn that it happened. It explains how to define the CloudEvent and its data with Zod, save the event alongside the change, and let a Cloudflare Queue consumer handle a repeated delivery without repeating its effect. Use it to decide which public event can reach an authorised client and how its identity survives the trip. For the connection that delivers changes to an open screen, also read keel-live."
---

# Publish and consume a committed fact

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Name the past-tense fact, producer, authorised audience, data owner and version in `../keel-contracts/SKILL.md`. Validate the CloudEvents 1.0 envelope together with the exact data for each type. Commands request changes. Presence is usually transient. Give each its own schema. Notes does this in `keel:apps/notes/packages/contracts/src/notes/events/note-events.ts`: `created`, `renamed`, `archived` and `attachment.added`, from the fixed source `urn:keel:notes`, with the commit's event id as the CloudEvent id, the note as the subject, and data of only the notebook id, the notebook's revision and the title. The attachment event adds the attachment's id, file name and size, and nothing about the bytes or who sent them; it is the fourth guarded statement of the finalise batch (`keel:apps/notes/apps/worker/src/modules/attachments/events.ts`), so the outbox, the activity consumer and the live delivery needed no change beyond naming the new type.
2. Store the event in the same Drizzle transaction as the domain change. If an internal fact needs a narrower audience, derive a minimal separate public event on the server and persist its identity once. Preserve internal causation separately. In Notes the outbox row is the last guarded statement of the commit's D1 batch, after the receipt and the notebook's revision bump (`keel:apps/notes/apps/worker/src/modules/notes/events.ts`), and it keeps who made the change in a column the public event does not have.
3. Follow `delivery.md`. Use Cloudflare Queues for durable asynchronous fan-out where required. Bound each dispatch, reconcile stranded rows, handle retries and poison events and exercise interruption after send. `delivery.md` also says where each piece lives in Notes and how the failure switches work.
4. When a client is entitled to that public event, forward its source, id, type, subject and validated data intact. The browser imports the same schema then maps the value to Redux. See `../keel-live/SKILL.md` for ordering and gaps. In Notes the notebook's object keeps the newest event the consumer handed it and every snapshot to a current member carries it as `lastEvent`; the web client stores it beside the list it came with (`keel:apps/notes/apps/web/src/modules/notes/redux/catalogue.ts`) and refetches the activity it explains (`keel:apps/notes/apps/web/src/modules/notes/redux/activity.ts`).
5. Deliver a duplicate, a gap and a delivery after revocation in a controlled environment. Show committed state, one business effect and an authorised observer's converged state via `../keel-verify/SKILL.md`. `keel:apps/notes/apps/worker/src/note-events.integration.test.ts` does each against the real Worker, queue, D1, object and WebSockets in workerd.

## Review checklist

- The event's data holds only what every member of its audience may read. Who acted, and any private field, stay on the outbox row.
- The outbox row is written in the commit's own batch and guarded like the receipt, so a refusal, a replay or a write that matched nothing leaves none.
- The dispatcher marks a row sent only after the queue accepted it, bounds its work, and a cron sweep sends what it missed.
- Each consumer validates envelope, type and data together, deduplicates in the same batch as its effect, and acknowledges after that batch committed.
- A malformed, unknown or exhausted delivery is quarantined where an operator can read it, and does not block the others.
- A consumer that applies events in order applies none ahead of one it has not applied, and resynchronises from the outbox for a gap.
- The event reaches a client only through a read that lists that client as a member now.
