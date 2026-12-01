import type { Bindings } from "./env.ts";
import { activityConsumer } from "./modules/activity/public.ts";
import {
  dispatchOutbox,
  type EventConsumer,
  handleEventBatch,
  ROUNDS_PER_SWEEP,
} from "./modules/events/public.ts";
import { liveConsumer } from "./modules/notebooks/public.ts";

/**
 * The consumers of the public note event queue, in the order they run for each
 * message. The business effect goes first, so by the time a member's open page
 * is told about an event, the activity line for it is already readable.
 */
export const eventConsumers: readonly EventConsumer[] = [
  activityConsumer,
  liveConsumer,
];

/** The Worker's `queue` handler: each delivery is validated and handled on its own. */
export async function queue(
  batch: MessageBatch<unknown>,
  env: Bindings,
): Promise<void> {
  await handleEventBatch(batch, env, eventConsumers);
}

/**
 * The cron trigger's sweep. It sends whatever the after-commit dispatch did
 * not: rows stranded because the Worker died after the commit, rows whose
 * claim expired because a dispatcher stopped half way, and rows whose send
 * failed and whose backoff has passed.
 */
export async function scheduled(
  _controller: ScheduledController,
  env: Bindings,
): Promise<void> {
  await dispatchOutbox(env, { rounds: ROUNDS_PER_SWEEP });
}
