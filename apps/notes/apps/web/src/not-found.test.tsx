// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";

import { NotFoundPage } from "./not-found.tsx";

afterEach(cleanup);

it("explains the missing page and links back to the notes", () => {
  render(<NotFoundPage />);
  expect(
    screen.getByRole("heading", { name: "This page could not be found" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "Your notes" }).getAttribute("href"),
  ).toBe("/notes");
});
