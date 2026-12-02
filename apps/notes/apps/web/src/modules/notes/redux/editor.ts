import {
  appFailure,
  isOutcomeUncertain,
  isRequestError,
} from "@keel/core/errors";
import { newCommandId } from "@keel/core/http";
import { defineForm, type FormState } from "@keel/form";
import { NOTE_BODY_MAX } from "@keel-notes/contracts/notes";
import {
  createListenerMiddleware,
  createSlice,
  type Middleware,
  type PayloadAction,
} from "@reduxjs/toolkit";

import { router } from "../../../router.ts";
import type { AppDispatch } from "../../../store.ts";
import { selectSelectedNotebookId } from "../../notebooks/public.ts";
import { signedOut } from "../../session/public.ts";
import { notesApi } from "./catalogue.ts";

export interface NoteValues {
  title: string;
  body: string;
}

/**
 * Where the current save stands. One save is one intent: the user's decision
 * to store this draft. It has one command identity, which is what lets the
 * server tell a retry of that decision from a second note.
 *
 * - `idle`: no save has been sent for the draft as it is now.
 * - `saving`: a request is in flight under `commandId`.
 * - `uncertain`: the request was sent but no usable answer came back, so the
 *   note may or may not exist. Saving again replays `commandId`.
 *
 * Editing the draft ends the intent (back to `idle`), so the next save is a
 * new decision with a new identity. A refusal is a definite answer and also
 * ends it.
 */
export type NoteSave =
  | { status: "idle" }
  | { status: "saving"; commandId: string }
  | { status: "uncertain"; commandId: string };

/** Copy for a save whose outcome is unknown. The server never wrote this: there was no reply to read. */
const UNCERTAIN_COPY =
  "We couldn't confirm that your note was saved. Your draft is still here. Retry to save it without making a duplicate.";
const REFUSED_COPY = "The note could not be saved.";
const INVALID_COPY =
  "The note could not be saved. Check the title and text, then try again.";

/** What to tell the user about a save that failed. */
function saveFailure(error: unknown): string {
  if (isOutcomeUncertain(error)) {
    return appFailure(error, UNCERTAIN_COPY).detail;
  }
  if (isRequestError(error) && error.code === "invalid_request") {
    // The server describes invalid input in terms of fields and limits, for developers.
    return appFailure({ ...error, detail: "" }, INVALID_COPY).detail;
  }
  return appFailure(error, REFUSED_COPY).detail;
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
    body: (value) =>
      value.length > NOTE_BODY_MAX
        ? `Use ${NOTE_BODY_MAX.toLocaleString("en-GB")} characters or fewer.`
        : undefined,
  },
  onSubmit: async ({ values, dispatch, rootState, signal }) => {
    const appDispatch = dispatch as AppDispatch;
    const previous = (rootState as { noteSave: NoteSave }).noteSave;
    // The notebook the URL names, or the person's own when it names none.
    const notebookId = selectSelectedNotebookId(
      rootState as Parameters<typeof selectSelectedNotebookId>[0],
    );
    // Saving an untouched draft again after an uncertain outcome is the same
    // intent, so it keeps its identity. Anything else is a new intent.
    const commandId =
      previous.status === "uncertain" ? previous.commandId : newCommandId();
    appDispatch(saveStarted({ commandId }));
    // While the request is out the draft can't change, and a second submit is ignored by the form.
    appDispatch(noteForm.actions.setReadOnly(true));
    let noteId: string;
    try {
      const request = appDispatch(
        notesApi.endpoints.createNote.initiate({
          ...values,
          commandId,
          notebookId,
        }),
      );
      signal.addEventListener("abort", () => request.abort(), { once: true });
      noteId = (await request.unwrap()).noteId;
      appDispatch(saveEnded());
    } catch (error) {
      if (isOutcomeUncertain(error)) {
        appDispatch(saveUncertain({ commandId }));
      } else {
        appDispatch(saveEnded());
      }
      return { submitError: saveFailure(error) };
    } finally {
      appDispatch(noteForm.actions.setReadOnly(false));
    }
    // The new note's id is only known here, so the navigation happens here too.
    await appDispatch(
      router.navigate("notes.detail", {
        params: { noteId },
        query: { notebook: notebookId },
      }),
    );
    return undefined;
  },
});

const IDLE: NoteSave = { status: "idle" };

const noteSave = createSlice({
  name: "noteSave",
  initialState: IDLE as NoteSave,
  reducers: {
    saveStarted: (
      _state,
      action: PayloadAction<{ commandId: string }>,
    ): NoteSave => ({ status: "saving", commandId: action.payload.commandId }),
    saveUncertain: (
      _state,
      action: PayloadAction<{ commandId: string }>,
    ): NoteSave => ({
      status: "uncertain",
      commandId: action.payload.commandId,
    }),
    saveEnded: (): NoteSave => IDLE,
  },
  extraReducers: (builder) => {
    builder.addCase(signedOut, () => IDLE);
    // A new decision needs a new identity, so any change to the draft ends the
    // intent. While a request is out the form ignores changes, so there is
    // nothing to end then.
    builder.addMatcher(
      (action) =>
        noteForm.actions.fieldChanged.match(action) ||
        noteForm.actions.setValue.match(action) ||
        noteForm.actions.patchValues.match(action) ||
        noteForm.actions.replaceValues.match(action),
      (state) => (state.status === "saving" ? state : IDLE),
    );
    builder.addMatcher(noteForm.actions.reset.match, () => IDLE);
  },
});

const { saveStarted, saveUncertain, saveEnded } = noteSave.actions;
export const noteSaveReducer = noteSave.reducer;

export const noteFormTarget = noteForm.target(
  (state: { noteForm: FormState<NoteValues> }) => state.noteForm,
);

type EditorState = { noteForm: FormState<NoteValues>; noteSave: NoteSave };

/** True while the save request is out. The Save button shows it as pending. */
export const selectIsSaving = (state: EditorState): boolean =>
  noteFormTarget.selectors.isSubmitting(state);

/** True when the last save may have gone through, so "Retry save" is offered. */
export const selectCanRetrySave = (state: EditorState): boolean =>
  state.noteSave.status === "uncertain";

export function createNotesMiddleware(): Middleware {
  const listeners = createListenerMiddleware();
  // A saved draft is spent: the next new note starts blank.
  listeners.startListening({
    predicate: (action) => noteForm.actions.submissionSucceeded.match(action),
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(noteForm.actions.reset());
    },
  });
  // A draft belongs to the person who wrote it.
  listeners.startListening({
    actionCreator: signedOut,
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(noteForm.actions.reset());
    },
  });
  return listeners.middleware;
}
