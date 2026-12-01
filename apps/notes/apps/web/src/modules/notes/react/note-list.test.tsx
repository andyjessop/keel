// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

import { createUnitStore } from "../../../test/unit-store.ts";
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

it("shows the empty state, not a table, when there are no notes", () => {
  render(
    <Provider store={createUnitStore()}>
      <NoteList />
    </Provider>,
  );
  expect(screen.getByRole("heading", { name: "No notes yet" })).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});
