import type { PublicNoteEvent } from "@keel-notes/contracts/notes";

import type { Bindings } from "../../env.ts";
import type { EventConsumer } from "../events/public.ts";
import { deliverEventToNotebook } from "./live.ts";

/**
 * The live half of the queue consumer: it tells the notebook's object about
 * an applied public note event, which then reaches every current member's
 * open socket in a snapshot.
 *
 * This is the path that does not depend on the Worker that took the write
 * still being alive. It records nothing in D1, so it has no deduplication
 * key: telling the object the same event twice is harmless, because the
 * object keeps the newest event by notebook revision and a round sends
 * nothing to a socket that already has it. A throw makes the queue deliver
 * the event again.
 *
 * Who receives it is not decided here. The object rereads D1's member set for
 * every round and sends only to people who belong to the notebook now, so an
 * event delivered after a removal reaches the removed person's socket as
 * nothing at all.
 */
export const liveConsumer: EventConsumer = {
  name: "live",
  handle: (env: Bindings, event: PublicNoteEvent): Promise<unknown> =>
    deliverEventToNotebook(env, event),
};
