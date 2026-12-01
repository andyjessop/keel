import {
  type PublicNoteEvent,
  publicNoteEvent,
} from "@keel-notes/contracts/notes";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Bindings } from "../../env.ts";
import { eventOutbox, eventQuarantine } from "./schema.ts";

/** A delivery is tried this many times before it is quarantined. */
export const MAX_DELIVERIES = 5;
const QUARANTINE_BODY_MAX = 8 * 1024;

/**
 * One reaction to a public note event. `name` keys what it has already done.
 * It resolves when its effect has committed, and throws when it hasn't:
 * `PermanentFailure` for something a retry cannot fix, anything else for a
 * failure that may pass.
 */
export interface EventConsumer {
  name: string;
  handle(env: Bindings, event: PublicNoteEvent): Promise<unknown>;
}

/** A failure retrying cannot fix. The delivery is quarantined. */
export class PermanentFailure extends Error {}

export type DeliveryResult =
  | { status: "done" }
  | { status: "quarantined"; reason: string }
  | { status: "retry"; reason: string };

/** The part of a Queue message the consumer uses, so a test can supply one. */
export interface Delivery {
  readonly body: unknown;
  readonly attempts: number;
  ack(): void;
  retry(options?: { delaySeconds?: number }): void;
}

const retryDelaySeconds = (attempts: number): number =>
  Math.min(2 ** Math.max(attempts - 1, 0), 60);

/**
 * The queue handler: one delivery at a time, each judged on its own, so a bad
 * message never holds up the others.
 *
 * 1. Envelope, type and data are validated together with the shared contract.
 *    A body that fails, or is not an event this producer wrote (its id is not
 *    in the outbox), is quarantined and acknowledged.
 * 2. Each consumer runs in turn. A message is acknowledged only after every
 *    consumer's effect has committed. A transient failure asks the queue to
 *    deliver it again, and a consumer that already finished ignores the
 *    repeat. A permanent failure, or a delivery that has used up its
 *    attempts, is quarantined with the reason and acknowledged.
 */
export async function handleEventBatch(
  batch: { readonly messages: readonly Delivery[] },
  env: Bindings,
  consumers: readonly EventConsumer[],
): Promise<DeliveryResult[]> {
  const results: DeliveryResult[] = [];
  for (const delivery of batch.messages) {
    let result: DeliveryResult;
    try {
      result = await handleDelivery(delivery, env, consumers);
    } catch (error) {
      // Even recording the quarantine failed. Let the queue deliver it again.
      result = { status: "retry", reason: reasonOf(error) };
    }
    if (result.status === "retry") {
      delivery.retry({ delaySeconds: retryDelaySeconds(delivery.attempts) });
    } else {
      delivery.ack();
    }
    results.push(result);
  }
  return results;
}

async function handleDelivery(
  delivery: Delivery,
  env: Bindings,
  consumers: readonly EventConsumer[],
): Promise<DeliveryResult> {
  const db = drizzle(env.DB);
  const parsed = publicNoteEvent.safeParse(delivery.body);
  if (!parsed.success) {
    const reason = `malformed: ${parsed.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join(".") || "event"} ${issue.message}`)
      .join("; ")}`;
    await quarantine(env, null, idOf(delivery.body), reason, delivery);
    return { status: "quarantined", reason };
  }
  const event = parsed.data;
  const known = await db
    .select({ eventId: eventOutbox.eventId })
    .from(eventOutbox)
    .where(eq(eventOutbox.eventId, event.id))
    .get();
  if (known === undefined) {
    const reason = "unknown event: the outbox never wrote this id";
    await quarantine(env, null, event.id, reason, delivery);
    return { status: "quarantined", reason };
  }

  for (const consumer of consumers) {
    try {
      await consumer.handle(env, event);
    } catch (error) {
      const reason = `${consumer.name}: ${reasonOf(error)}`;
      if (error instanceof PermanentFailure) {
        await quarantine(env, consumer.name, event.id, reason, delivery);
        return { status: "quarantined", reason };
      }
      if (delivery.attempts >= MAX_DELIVERIES) {
        const exhausted = `exhausted after ${delivery.attempts} deliveries, ${reason}`;
        await quarantine(env, consumer.name, event.id, exhausted, delivery);
        return { status: "quarantined", reason: exhausted };
      }
      return { status: "retry", reason };
    }
  }
  return { status: "done" };
}

async function quarantine(
  env: Bindings,
  consumer: string | null,
  eventId: string | null,
  reason: string,
  delivery: Delivery,
): Promise<void> {
  await drizzle(env.DB)
    .insert(eventQuarantine)
    .values({
      consumer,
      eventId,
      reason: reason.slice(0, 500),
      body: bodyText(delivery.body),
      attempts: delivery.attempts,
      quarantinedAt: Date.now(),
    });
  console.error(`event quarantined (${reason})`);
}

function bodyText(body: unknown): string {
  let text: string;
  try {
    text =
      typeof body === "string" ? body : (JSON.stringify(body) ?? String(body));
  } catch {
    text = String(body);
  }
  return text.slice(0, QUARANTINE_BODY_MAX);
}

function idOf(body: unknown): string | null {
  if (typeof body === "object" && body !== null && "id" in body) {
    const { id } = body as { id: unknown };
    return typeof id === "string" ? id.slice(0, 128) : null;
  }
  return null;
}

function reasonOf(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).slice(0, 300);
}
