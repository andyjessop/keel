// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

import { createUnitStore } from "../../../test/unit-store.ts";
import { notesApi } from "../redux/catalogue.ts";
import { NoteRow } from "./note-row.tsx";

afterEach(cleanup);

function storeWithNote(archiving: boolean) {
  const store = createUnitStore(
    archiving ? { notesUi: { archive: { status: "running", id: "n1" } } } : {},
  );
  store.dispatch(
    notesApi.util.upsertQueryEntries([
      {
        endpointName: "liveNotes",
        arg: undefined,
        value: {
          ids: ["n1"],
          byId: {
            n1: {
              id: "n1",
              title: "Apples",
              body: "",
              updatedAt: "2026-11-01T10:00:00Z",
            },
          },
        },
      },
    ]),
  );
  return store;
}

const renderRow = (archiving: boolean) =>
  render(
    <Provider store={storeWithNote(archiving)}>
      <table>
        <tbody>
          <NoteRow id="n1" />
        </tbody>
      </table>
    </Provider>,
  );

it("links to the note and names the archive button after it", () => {
  renderRow(false);
  expect(
    screen.getByRole("link", { name: "Apples" }).getAttribute("href"),
  ).toBe("/notes/n1");
  expect(
    screen
      .getByRole("button", { name: "Archive Apples" })
      .hasAttribute("disabled"),
  ).toBe(false);
});

it("disables the archive button while that note is being archived", () => {
  renderRow(true);
  expect(
    screen
      .getByRole("button", { name: "Archive Apples" })
      .hasAttribute("disabled"),
  ).toBe(true);
});
