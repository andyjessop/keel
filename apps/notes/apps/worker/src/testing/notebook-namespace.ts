import type {
  RemoveMemberInput,
  RemoveMemberOutcome,
} from "@keel-notes/contracts/notebooks";
import { drizzle } from "drizzle-orm/d1";

import type { Bindings } from "../env.ts";
import { removeMember } from "../modules/notebooks/public.ts";
import type { Actor } from "../modules/session/public.ts";

/** What a test double of the notebook object was told, in order. */
export interface ObjectCall {
  kind: "notifyChanged" | "deliverEvent" | "revokeMember";
  notebookId: string;
  revision?: number;
}

/**
 * A stand-in for the `NOTEBOOK` namespace, for tests that call the Worker's
 * HTTP app directly in Node, where workerd's Durable Objects don't run. It
 * records each notification, and `revokeMember` removes the member with the
 * real operation against the real D1, as the object does, without the
 * ordering the object adds. The object itself is tested in
 * `notebook-object.integration.test.ts`, inside workerd.
 */
export function fakeNotebookNamespace(d1: D1Database): {
  namespace: Bindings["NOTEBOOK"];
  calls: ObjectCall[];
} {
  const calls: ObjectCall[] = [];
  const stub = (notebookId: string): object => ({
    notifyChanged: (_id: string, revision: number): Promise<void> => {
      calls.push({ kind: "notifyChanged", notebookId, revision });
      return Promise.resolve();
    },
    deliverEvent: (): Promise<void> => {
      calls.push({ kind: "deliverEvent", notebookId });
      return Promise.resolve();
    },
    revokeMember: (
      actor: Actor,
      input: RemoveMemberInput,
    ): Promise<RemoveMemberOutcome> => {
      calls.push({ kind: "revokeMember", notebookId });
      return removeMember(
        {
          db: drizzle(d1),
          now: Date.now,
          newEventId: () => crypto.randomUUID(),
        },
        actor,
        input,
      );
    },
  });
  const namespace = {
    idFromName: (name: string) => name,
    get: (name: string) => stub(name),
  } as unknown as Bindings["NOTEBOOK"];
  return { namespace, calls };
}
