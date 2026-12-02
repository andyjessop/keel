import { expect } from "@playwright/test";

/** URL of the read-only resource ledger entry in the browser build. */
export const DIAGNOSTICS_ENTRY = "/build/testing/diagnostics.js";

/** Read the shared resource ledger. Never disposes of anything. */
export async function readResources(page) {
  return page.evaluate(async (url) => {
    const diagnostics = await import(url);
    return diagnostics.resourceSnapshot();
  }, DIAGNOSTICS_ENTRY);
}

/**
 * The detached baseline: every counted resource is released. `detail` names
 * the owner and kind of anything still held, so a leak identifies itself.
 */
export async function expectReleased(page) {
  const snapshot = await readResources(page);
  expect(
    { totals: snapshot.totals, detail: snapshot.detail },
    "Removed components must release every counted resource",
  ).toEqual({
    totals: {
      attachments: 0,
      machines: 0,
      listeners: 0,
      timers: 0,
      frames: 0,
      observers: 0,
      captures: 0,
      subscriptions: 0,
      operations: 0,
      services: 0,
    },
    detail: {},
  });
}

/** Number of stale callbacks discarded so far. Compare before and after a race. */
export async function lateCallbacks(page) {
  return (await readResources(page)).lateCallbacks;
}
