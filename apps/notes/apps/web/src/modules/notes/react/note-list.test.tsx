// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

import { createUnitStore } from "../../../test/unit-store.ts";
import { notesApi } from "../redux/catalogue.ts";
import { NoteList } from "./note-list.tsx";

afterEach(cleanup);

it("announces a failed archive as an alert with a dismiss action", () => {
  render(
    <Provider
      store={createUnitStore({
        notesUi: {
          loadMore: { status: "idle" },
          archive: {
            status: "failed",
            id: "n1",
            detail: "That note could not be archived.",
            requestId: null,
          },
        },
      })}
    >
      <NoteList />
    </Provider>,
  );
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toContain("That note could not be archived.");
  expect(
    screen.getByRole("button", { name: "Dismiss" }).getAttribute("type"),
  ).toBe("button");
});

function storeWithList(
  items: Record<string, object>,
  preloaded: Parameters<typeof createUnitStore>[0] = {},
) {
  const store = createUnitStore(preloaded);
  store.dispatch(
    notesApi.util.upsertQueryEntries([
      {
        endpointName: "listNotes",
        arg: undefined,
        value: {
          ids: Object.keys(items),
          byId: items as never,
          nextCursor: null,
        },
      },
    ]),
  );
  return store;
}

it("shows the empty state, not a table, when the list has loaded and has no notes", () => {
  render(
    <Provider store={storeWithList({})}>
      <NoteList />
    </Provider>,
  );
  expect(screen.getByRole("heading", { name: "No notes yet" })).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("says it is loading, not that there are no notes, before the list has arrived", () => {
  render(
    <Provider store={createUnitStore()}>
      <NoteList />
    </Provider>,
  );
  const statuses = screen
    .getAllByRole("status")
    .map((status) => status.textContent);
  expect(statuses.some((text) => text?.includes("Loading notes"))).toBe(true);
  expect(screen.queryByRole("heading", { name: "No notes yet" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Notes" })).toBeTruthy();
});

it("announces an uncertain archive outcome with Retry archive and Dismiss", () => {
  render(
    <Provider
      store={storeWithList(
        {},
        {
          notesUi: {
            loadMore: { status: "idle" },
            archive: {
              status: "uncertain",
              id: "n1",
              commandId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a01",
              expectedRevision: 1,
              detail: "We couldn't confirm that the note was archived.",
              requestId: null,
            },
          },
        },
      )}
    >
      <NoteList />
    </Provider>,
  );
  expect(screen.getByRole("alert").textContent).toContain(
    "We couldn't confirm that the note was archived.",
  );
  expect(
    screen.getByRole("button", { name: "Retry archive" }).getAttribute("type"),
  ).toBe("button");
  expect(screen.getByRole("button", { name: "Dismiss" })).toBeTruthy();
});

it("offers no Retry archive after a definite refusal", () => {
  render(
    <Provider
      store={storeWithList(
        {},
        {
          notesUi: {
            loadMore: { status: "idle" },
            archive: {
              status: "failed",
              id: "n1",
              detail: "No.",
              requestId: null,
            },
          },
        },
      )}
    >
      <NoteList />
    </Provider>,
  );
  expect(screen.queryByRole("button", { name: "Retry archive" })).toBeNull();
});

it("shows the revision of a live notebook, and nothing for one that is not", () => {
  const live = createUnitStore();
  live.dispatch(
    notesApi.util.upsertQueryEntries([
      {
        endpointName: "listNotes",
        arg: undefined,
        value: { ids: [], byId: {}, nextCursor: null, revision: 14 },
      },
    ]),
  );
  render(
    <Provider store={live}>
      <NoteList />
    </Provider>,
  );
  expect(screen.getByText("Live: notebook revision 14")).toBeTruthy();
  cleanup();

  render(
    <Provider store={storeWithList({})}>
      <NoteList />
    </Provider>,
  );
  expect(screen.queryByText(/notebook revision/)).toBeNull();
});
