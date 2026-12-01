/** What other server modules may use from the events module. */

export {
  type Delivery,
  type DeliveryResult,
  type EventConsumer,
  handleEventBatch,
  MAX_DELIVERIES,
  PermanentFailure,
} from "./consumer.ts";
export {
  type DispatchReport,
  dispatchAfterCommit,
  dispatchOutbox,
  InjectedCrash,
  LEASE_MS_DEFAULT,
  MAX_ATTEMPTS,
  ROUNDS_PER_SWEEP,
} from "./dispatcher.ts";
export { eventOutbox, eventQuarantine, processedEvents } from "./schema.ts";
