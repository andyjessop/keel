// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

import { createUnitStore } from "../../../test/unit-store.ts";
import { notebooksApi } from "../redux/catalogue.ts";
import { NotebookSwitcher } from "./notebook-switcher.tsx";
import { SharePanel } from "./share-panel.tsx";

afterEach(cleanup);

const personal = {
  id: "personal-u1",
  name: "Ada's notes",
  role: "owner" as const,
  personal: true,
  revision: 4,
};
const shared = {
  id: "shared-1",
  name: "Grace's notes",
  role: "member" as const,
  personal: false,
  revision: 9,
};

/** A store whose notebook list and the personal notebook's members are already loaded. */
function storeWith(role: "owner" | "member") {
  const store = createUnitStore();
  const mine = { ...personal, role };
  store.dispatch(
    notebooksApi.util.upsertQueryEntries([
      {
        endpointName: "listNotebooks",
        arg: undefined,
        value: {
          ids: [mine.id, shared.id],
          byId: { [mine.id]: mine, [shared.id]: shared },
        },
      },
      {
        endpointName: "listMembers",
        arg: { notebookId: personal.id },
        value: {
          notebookId: personal.id,
          membersRevision: 2,
          members: [
            { userId: "u1", name: "Ada", role: "owner" as const },
            { userId: "u2", name: "Mel", role: "member" as const },
          ],
        },
      },
    ]),
  );
  return store;
}

const renderIn = (store: ReturnType<typeof storeWith>, ui: React.ReactNode) =>
  render(<Provider store={store}>{ui}</Provider>);

it("lets an owner remove a member, with one button named after each, and share by email", () => {
  renderIn(storeWith("owner"), <SharePanel />);

  expect(screen.getByRole("button", { name: "Remove Mel" })).toBeTruthy();
  // The owner can't be removed from their own notebook, so there is no button for Ada.
  expect(screen.queryByRole("button", { name: "Remove Ada" })).toBeNull();
  expect(screen.getByLabelText("Email address")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
});

it("shows a member who belongs but nothing to press", () => {
  renderIn(storeWith("member"), <SharePanel />);

  expect(screen.getByText("Mel")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  expect(screen.queryByLabelText("Email address")).toBeNull();
});

it("offers my notebooks, with the shared one marked, and my own selected", () => {
  renderIn(storeWith("owner"), <NotebookSwitcher />);

  const select = screen.getByLabelText("Notebook") as HTMLSelectElement;
  expect(select.value).toBe("");
  expect([...select.options].map((option) => option.textContent)).toEqual([
    "Ada's notes",
    "Grace's notes (shared with you)",
  ]);
});
