// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

import { createUnitStore } from "../../../test/unit-store.ts";
import { activityApi } from "../redux/activity.ts";
import { ActivityPanel } from "./activity-panel.tsx";

afterEach(cleanup);

const E1 = "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a41";
const E2 = "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a42";
const E3 = "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a43";

/** A store that knows which notebook is mine and has this activity cached for it. */
function storeWith(items: readonly object[]) {
  const store = createUnitStore({
    router: {
      current: {
        name: "notes",
        params: {},
        query: { sort: "updated", notebook: "shared-1" },
      },
    } as never,
  });
  store.dispatch(
    activityApi.util.upsertQueryEntries([
      {
        endpointName: "listActivity",
        arg: { notebookId: "shared-1" },
        value: { notebookId: "shared-1", items: items as never },
      },
    ]),
  );
  return store;
}

it("says who did what to which note, newest first", () => {
  const line = (
    eventId: string,
    kind: string,
    title: string,
    name: string,
  ) => ({
    eventId,
    kind,
    noteId: "n1",
    title,
    actor: { userId: "u2", name },
    notebookRevision: 3,
    occurredAt: "2026-12-01T10:00:00.000Z",
  });
  const store = storeWith([
    line(E3, "attached", "Shopping", "Ada"),
    line(E2, "archived", "Shopping", "Grace"),
    line(E1, "renamed", "Shopping", "Mel"),
  ]);
  render(
    <Provider store={store}>
      <ActivityPanel />
    </Provider>,
  );
  const lines = screen.getAllByRole("listitem").map((item) => item.textContent);
  expect(lines).toHaveLength(3);
  expect(lines[0]).toContain("Ada attached a file to “Shopping”");
  expect(lines[1]).toContain("Grace archived “Shopping”");
  expect(lines[2]).toContain("Mel renamed “Shopping”");
});

it("says nothing has happened yet, rather than showing an empty list", () => {
  render(
    <Provider store={storeWith([])}>
      <ActivityPanel />
    </Provider>,
  );
  expect(screen.queryByRole("list")).toBeNull();
  expect(
    screen.getByRole("region", { name: "Activity" }).textContent,
  ).toContain("Nothing has happened");
});

it("says it is loading before the activity has arrived", () => {
  render(
    <Provider store={createUnitStore()}>
      <ActivityPanel />
    </Provider>,
  );
  expect(screen.getByRole("status").textContent).toContain("Loading activity");
});
