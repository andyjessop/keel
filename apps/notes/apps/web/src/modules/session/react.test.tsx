// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

import { createUnitStore } from "../../test/unit-store.ts";
import { SignInPage, SignUpPage } from "./react.tsx";

afterEach(cleanup);

it("keeps the sign-in fields labelled and the submit button an explicit submit", () => {
  render(
    <Provider store={createUnitStore()}>
      <SignInPage />
    </Provider>,
  );
  expect(screen.getByLabelText("Email").getAttribute("name")).toBe("email");
  expect(screen.getByLabelText("Password").getAttribute("name")).toBe(
    "password",
  );
  expect(
    screen.getByRole("button", { name: "Sign in" }).getAttribute("type"),
  ).toBe("submit");
  expect(screen.queryByRole("alert")).toBeNull();
});

function storeWithFormState(patch: object) {
  const base = createUnitStore().getState().signInForm;
  return createUnitStore({ signInForm: { ...base, ...patch } });
}

it("announces a field error once the field has been left", () => {
  render(
    <Provider
      store={storeWithFormState({
        touched: { email: true },
        errors: { email: "Enter your email address." },
      })}
    >
      <SignInPage />
    </Provider>,
  );
  expect(screen.getByRole("alert").textContent).toBe(
    "Enter your email address.",
  );
  expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe(
    "true",
  );
});

it("announces a rejected sign-in", () => {
  render(
    <Provider
      store={storeWithFormState({ submitError: "Check your details." })}
    >
      <SignInPage />
    </Provider>,
  );
  expect(screen.getByRole("alert").textContent).toContain(
    "Check your details.",
  );
});

it("labels the sign-up fields, and links between signing in and creating an account", () => {
  render(
    <Provider store={createUnitStore()}>
      <SignUpPage />
    </Provider>,
  );
  expect(screen.getByLabelText("Name").getAttribute("name")).toBe("name");
  expect(screen.getByLabelText("Email").getAttribute("name")).toBe("email");
  expect(screen.getByLabelText("Password").getAttribute("autocomplete")).toBe(
    "new-password",
  );
  expect(
    screen.getByRole("button", { name: "Create account" }).getAttribute("type"),
  ).toBe("submit");
  expect(
    screen.getByRole("link", { name: /Sign in/ }).getAttribute("href"),
  ).toBe("/sign-in");
  cleanup();
  render(
    <Provider store={createUnitStore()}>
      <SignInPage />
    </Provider>,
  );
  expect(
    screen
      .getByRole("link", { name: "Create an account" })
      .getAttribute("href"),
  ).toBe("/sign-up");
});

it("announces a refused sign-up", () => {
  const base = createUnitStore().getState().signUpForm;
  render(
    <Provider
      store={createUnitStore({
        signUpForm: { ...base, submitError: "That email is taken." },
      })}
    >
      <SignUpPage />
    </Provider>,
  );
  expect(screen.getByRole("alert").textContent).toContain(
    "That email is taken.",
  );
});
