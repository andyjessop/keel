import { createTestHarness } from "@keel/test";

import { createTestRouter } from "../router.ts";
import { createAppStore } from "../store.ts";
import { ada, membersOf, notebooksOf, personalNotebook } from "./fixtures.ts";

export const createAppTestHarness = () =>
  createTestHarness({
    createRouter: createTestRouter,
    createStore: createAppStore,
  });

type Harness = ReturnType<typeof createAppTestHarness>;

/**
 * The notes routes ask for the person's notebooks as they open. A test that is
 * about something else answers that request with the personal notebook alone,
 * as often as it is asked, and doesn't have to ask for it. The same goes for
 * who is in it, which the notes page loads beside the list.
 */
export function withPersonalNotebook(app: Harness): void {
  app.http
    .get("/api/notebooks")
    .times(20)
    .optionally()
    .reply(200, notebooksOf(personalNotebook));
  app.http
    .get(`/api/notebooks/${personalNotebook.id}/members`)
    .times(20)
    .optionally()
    .reply(200, membersOf(personalNotebook.id, 1, ada));
}
