import { appFailure } from "@keel/core/errors";
import { defineForm, type FormState } from "@keel/form";

import { router } from "../../../router.ts";
import type { AppDispatch } from "../../../store.ts";
import { notesApi } from "./catalogue.ts";

export interface NoteValues {
  title: string;
  body: string;
}

export const noteForm = defineForm<NoteValues>({
  name: "noteForm",
  initialValues: { title: "", body: "" },
  validateOn: ["change", "blur", "submit"],
  validationDebounceMs: { change: 150 },
  // Typing in one field validates only that field.
  dependencies: {},
  fields: {
    title: (value) => {
      if (value.trim() === "") {
        return "Enter a title.";
      }
      return value.length > 80 ? "Use 80 characters or fewer." : undefined;
    },
  },
  onSubmit: async ({ values, dispatch, signal }) => {
    const appDispatch = dispatch as AppDispatch;
    const request = appDispatch(notesApi.endpoints.createNote.initiate(values));
    signal.addEventListener("abort", () => request.abort(), { once: true });
    try {
      const note = await request.unwrap();
      // The new note's id is only known here, so the navigation happens here too.
      await appDispatch(
        router.navigate("notes.detail", { params: { noteId: note.id } }),
      );
    } catch (error) {
      return {
        submitError: appFailure(error, "The note could not be saved.").detail,
      };
    }
    return undefined;
  },
});

export const noteFormTarget = noteForm.target(
  (state: { noteForm: FormState<NoteValues> }) => state.noteForm,
);
