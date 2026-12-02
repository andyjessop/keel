// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { afterEach, expect, it } from "vitest";

import { createUnitStore } from "../../../test/unit-store.ts";
import { NoteEditor } from "./note-editor.tsx";

afterEach(cleanup);

function storeWith(
  form: object,
  save: { status: "idle" } | { status: "uncertain"; commandId: string } = {
    status: "idle",
  },
) {
  const base = createUnitStore().getState().noteForm;
  return createUnitStore({
    noteForm: { ...base, ...form },
    noteSave: save,
  });
}

it("labels the fields and makes Save an explicit submit button", () => {
  render(
    <Provider store={createUnitStore()}>
      <NoteEditor />
    </Provider>,
  );
  expect(screen.getByLabelText("Title").getAttribute("name")).toBe("title");
  expect(screen.getByLabelText("Note").getAttribute("name")).toBe("body");
  const save = screen.getByRole("button", { name: "Save" });
  expect(save.getAttribute("type")).toBe("submit");
  expect(save.getAttribute("aria-busy")).not.toBe("true");
  expect(screen.queryByRole("alert")).toBeNull();
});

it("shows Save as pending and locks the fields while the request is out", () => {
  render(
    <Provider
      store={storeWith({
        status: "submitting",
        readOnly: true,
        values: { title: "Ideas", body: "" },
      })}
    >
      <NoteEditor />
    </Provider>,
  );
  const save = screen.getByRole("button", { name: "Save" });
  expect(save.getAttribute("aria-busy")).toBe("true");
  expect(save.hasAttribute("disabled")).toBe(true);
  expect(screen.getByLabelText("Title").hasAttribute("readonly")).toBe(true);
});

it("announces a lost reply beside the draft and offers Retry save", () => {
  render(
    <Provider
      store={storeWith(
        {
          status: "error",
          values: { title: "Ideas", body: "Some thoughts." },
          submitError: "We couldn't confirm that your note was saved.",
        },
        {
          status: "uncertain",
          commandId: "6a1f4a66-7f6c-4a0e-9d57-0f6c2f5b1a01",
        },
      )}
    >
      <NoteEditor />
    </Provider>,
  );
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toContain("We couldn't confirm");
  expect(
    screen.getByRole("button", { name: "Retry save" }).getAttribute("type"),
  ).toBe("button");
  expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe(
    "Ideas",
  );
});

it("shows a refusal as an alert without a retry action", () => {
  render(
    <Provider
      store={storeWith({
        status: "error",
        submitError: "The note could not be saved.",
      })}
    >
      <NoteEditor />
    </Provider>,
  );
  expect(screen.getByRole("alert").textContent).toContain(
    "The note could not be saved.",
  );
  expect(screen.queryByRole("button", { name: "Retry save" })).toBeNull();
});

it("shows a field error on the note text beside the field", () => {
  render(
    <Provider
      store={storeWith({ errors: { body: "Use 20,000 characters or fewer." } })}
    >
      <NoteEditor />
    </Provider>,
  );
  expect(screen.getByRole("alert").textContent).toBe(
    "Use 20,000 characters or fewer.",
  );
});
