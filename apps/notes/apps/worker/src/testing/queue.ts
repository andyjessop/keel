import type { PublicNoteEvent } from "@keel-notes/contracts/notes";

import type { Bindings } from "../env.ts";

/**
 * A stand-in for the `EVENTS` queue producer, for tests that run in Node. It
 * records what was sent, and can be told to refuse. The real queue, with a real
 * consumer, is exercised in `note-events.integration.test.ts` inside workerd.
 */
export interface FakeQueue {
  queue: Bindings["EVENTS"];
  sent: PublicNoteEvent[];
  /** While set, `send` rejects with this error. */
  failWith: Error | undefined;
}

export function fakeQueue(): FakeQueue {
  const fake: FakeQueue = {
    sent: [],
    failWith: undefined,
    queue: {
      send: (message: PublicNoteEvent): Promise<void> => {
        if (fake.failWith !== undefined) {
          return Promise.reject(fake.failWith);
        }
        fake.sent.push(message);
        return Promise.resolve();
      },
      sendBatch: (): Promise<void> => Promise.reject(new Error("unused")),
    } as unknown as Bindings["EVENTS"],
  };
  return fake;
}
