import { createTestHarness } from "@keel/test";

import { createTestRouter } from "../router.ts";
import { createAppStore } from "../store.ts";
import {
  activityOf,
  ada,
  membersOf,
  notebooksOf,
  personalNotebook,
} from "./fixtures.ts";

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
  app.http
    .get(`/api/notebooks/${personalNotebook.id}/activity`)
    .times(20)
    .optionally()
    .reply(200, activityOf(personalNotebook.id));
}

/**
 * The notes page also loads the open notebook's activity. A test that is not
 * about it answers that request with an empty list, as often as it is asked.
 */
export function withEmptyActivity(
  app: Harness,
  ...notebookIds: string[]
): void {
  for (const notebookId of notebookIds) {
    app.http
      .get(`/api/notebooks/${notebookId}/activity`)
      .times(20)
      .optionally()
      .reply(200, activityOf(notebookId));
  }
}
