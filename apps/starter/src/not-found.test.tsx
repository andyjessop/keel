// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { NotFoundPage } from "./not-found.tsx";

afterEach(cleanup);

it("explains that the page could not be found", () => {
  render(<NotFoundPage />);
  expect(
    screen.getByRole("heading", { name: "This page could not be found" }),
  ).toBeTruthy();
  expect(screen.getByText("Check the address and try again.")).toBeTruthy();
});
