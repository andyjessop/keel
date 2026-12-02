import type { PublicNoteEvent } from "@keel-notes/contracts/notes";
import { drizzle } from "drizzle-orm/d1";

import type { Bindings } from "../../env.ts";
import type { EventConsumer } from "../events/public.ts";
import { applyEvent, CONSUMER } from "./apply.ts";

/**
 * The business half of the queue consumer: a public note event becomes a line
 * of the notebook's activity. `applyEvent` holds the rules (deduplication,
 * revision order, resynchronisation); this adapts it to the consumer
 * interface. It resolves after the activity rows, the processed keys and the
 * cursor have committed in one D1 batch, which is when the queue message may
 * be acknowledged.
 */
export const activityConsumer: EventConsumer = {
  name: CONSUMER,
  handle: (env: Bindings, event: PublicNoteEvent): Promise<unknown> =>
    applyEvent(drizzle(env.DB), event),
};
