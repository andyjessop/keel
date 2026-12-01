// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

import { createUnitStore } from "../../../test/unit-store.ts";
import { AccessTokensPage } from "../react.tsx";
import { tokensApi } from "../redux/catalogue.ts";
import { tokenCreated } from "../redux/creation.ts";

afterEach(cleanup);

const SECRET = `keel_pat_${"Z".repeat(43)}`;
const desk = {
  id: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a10",
  name: "Desk",
  hint: "ZZZZ",
  scopes: ["notes:read", "notes:write"] as ("notes:read" | "notes:write")[],
  audience: "/api/mcp" as const,
  createdAt: "2026-12-01T10:00:00.000Z",
  expiresAt: "2099-12-31T10:00:00.000Z",
  status: "active" as const,
};
const stale = {
  ...desk,
  id: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a11",
  name: "Old laptop",
  scopes: ["notes:read" as const],
  hint: "OLDX",
  status: "expired" as const,
};

function store() {
  const unit = createUnitStore();
  unit.dispatch(
    tokensApi.util.upsertQueryEntries([
      {
        endpointName: "listTokens",
        arg: undefined,
        value: {
          ids: [desk.id, stale.id],
          byId: { [desk.id]: desk, [stale.id]: stale },
        },
      },
    ]),
  );
  return unit;
}

const renderPage = (unit: ReturnType<typeof store>) =>
  render(
    <Provider store={unit}>
      <AccessTokensPage />
    </Provider>,
  );

it("lists each token with what it may do, how to tell it apart and a Revoke button named after it", () => {
  renderPage(store());

  const table = screen.getByRole("table", { name: "Your access tokens" });
  const rows = within(table).getAllByRole("row");
  // The header and two tokens.
  expect(rows).toHaveLength(3);
  expect(within(rows[1] as HTMLElement).getByText("Desk")).toBeTruthy();
  expect(
    within(rows[1] as HTMLElement).getByText("Read and write"),
  ).toBeTruthy();
  expect(within(rows[1] as HTMLElement).getByText("…ZZZZ")).toBeTruthy();
  expect(within(rows[2] as HTMLElement).getByText("Read only")).toBeTruthy();
  expect(within(rows[2] as HTMLElement).getByText("Expired")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Revoke Desk" })).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Revoke Old laptop" }),
  ).toBeTruthy();
});

it("offers a form with a name, what the token may do and how long it lasts", () => {
  renderPage(store());

  const form = screen.getByRole("form", { name: "Create a token" });
  expect(within(form).getByLabelText("Name")).toBeTruthy();
  const access = within(form).getByLabelText("Access") as HTMLSelectElement;
  expect(access.value).toBe("read");
  expect(
    Array.from(access.options).map((option) => option.textContent),
  ).toEqual(["Read notes", "Read and rename notes"]);
  expect(
    (within(form).getByLabelText("Expires after") as HTMLSelectElement).value,
  ).toBe("30");
  expect(
    within(form).getByRole("button", { name: "Create token" }),
  ).toBeTruthy();
});

it("shows a new token's secret once, in a copyable control, and not in the list", () => {
  const unit = store();
  renderPage(unit);
  expect(screen.queryByText(SECRET)).toBeNull();

  unit.dispatch(tokenCreated({ ...desk, token: SECRET }));
  // Rendering again with the same store shows the reveal.
  cleanup();
  renderPage(unit);

  expect(screen.getByText(SECRET)).toBeTruthy();
  expect(screen.getByText(/It won't be shown again/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Copy the token" })).toBeTruthy();
  const table = screen.getByRole("table", { name: "Your access tokens" });
  expect(within(table).queryByText(SECRET)).toBeNull();
});

it("says there are no tokens when there are none", () => {
  const unit = createUnitStore();
  unit.dispatch(
    tokensApi.util.upsertQueryEntries([
      {
        endpointName: "listTokens",
        arg: undefined,
        value: { ids: [], byId: {} },
      },
    ]),
  );
  renderPage(unit);
  expect(screen.getByText("No access tokens")).toBeTruthy();
});
