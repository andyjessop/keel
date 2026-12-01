# Defining and using a form

## Define it in the owning module

This is the note editor from `keel:apps/notes/apps/web/src/modules/notes/redux/editor.ts`:

```ts
import { appFailure } from "@keel/core/errors";
import { defineForm, type FormState } from "@keel/form";

export interface NoteValues {
  title: string;
  body: string;
}

export const noteForm = defineForm<NoteValues>({
  name: "noteForm",
  initialValues: { title: "", body: "" },
  validateOn: ["change", "blur", "submit"],
  validationDebounceMs: { change: 150 },
  dependencies: {},                       // typing in one field validates only that field
  fields: {
    title: (value) => (value.trim() === "" ? "Enter a title." : undefined),
  },
  onSubmit: async ({ values, dispatch, signal }) => {
    const appDispatch = dispatch as AppDispatch;
    const request = appDispatch(notesApi.endpoints.createNote.initiate(values));
    signal.addEventListener("abort", () => request.abort(), { once: true });
    try {
      const note = await request.unwrap();
      await appDispatch(router.navigate("notes.detail", { params: { noteId: note.id } }));
    } catch (error) {
      return { submitError: appFailure(error, "The note could not be saved.").detail };
    }
    return undefined;
  },
});

export const noteFormTarget = noteForm.target(
  (state: { noteForm: FormState<NoteValues> }) => state.noteForm,
);
```

Wire it into the store like a module slice (`../keel-modules/store-wiring.md`): `noteForm: noteForm.reducer` in `createRootReducer`, and `noteFormTarget.middleware` in the middleware. Give `target` a selector typed against the form's own state, not `AppRootState`, which would make a type cycle.

`onSubmit` gets a plain Redux `dispatch`. Cast it to `AppDispatch` (a type-only import from `src/store.ts`) to dispatch thunks and endpoints.

## Submission

`onSubmit` runs in the form's middleware. Its `signal` fires if the form is reset or submitted again; abort the request when it does, as above. Return `{ submitError }` with a message from `appFailure` when the server refuses, or `{ errors }` with field errors (see `validation.md`). Returning nothing means success, and the form dispatches `submissionSucceeded`.

After success, either navigate inside `onSubmit`, as above, when you need something from the response such as the new record's id. Otherwise listen for `submissionSucceeded` in the module's middleware, as the sign-in form does in `keel:apps/notes/apps/web/src/modules/session/redux.ts` (`../keel-state/effects.md`).

## Field components select their own state

```tsx
const TitleField: FC = () => {
  const dispatch = useAppDispatch();
  const value = useAppSelector(noteFormTarget.selectors.value("title"));
  const error = useAppSelector(noteFormTarget.selectors.error("title"));
  const touched = useAppSelector(noteFormTarget.selectors.touched("title"));
  return (
    <TextField
      label="Title"
      name="title"
      value={value}
      error={touched ? error : undefined}
      onChange={(event) => dispatch(noteForm.actions.fieldChanged("title", event.currentTarget.value))}
      onBlur={() => dispatch(noteForm.actions.fieldBlurred("title"))}
    />
  );
};
```

The form component composes the fields, owns the submit, and selects only what it draws itself (`canSubmit`). The submit error is its own small component that selects `submitError`. Typing into one field re-renders only that field. Use `value`, never `defaultValue`. The full editor is `keel:apps/notes/apps/web/src/modules/notes/react/note-editor.tsx`.

## Loading initial values

To edit something that already exists, set the loaded data as both the values and the clean baseline, either with `extraReducer` on the endpoint's fulfilled action:

```ts
extraReducer: (state, action) => {
  if (notesApi.endpoints.getNote.matchFulfilled(action)) {
    return { ...state, values: action.payload, initialValues: action.payload };
  }
},
```

or by dispatching `noteForm.actions.reinitialize({ values, options })` from the module's middleware. Its options (`keepDirtyValues`, `keepTouched`, `keepSubmitState`) can keep what the user has already done.

## Selectors and actions

| Selectors (on `target.selectors`) | Actions (on `form.actions`) |
| --- | --- |
| `value(path)`, `error(path)`, `touched(path)`, `dirty(path)` | `fieldChanged(path, value)`, `fieldBlurred(path)`, `setValue`, `patchValues`, `replaceValues` |
| `values`, `initialValues`, `errors`, `isDirty`, `isValid`, `isValidating` | `submit()`, `reset()`, `reinitialize({ values, options })`, `validate({ path })` |
| `isSubmitting`, `canSubmit`, `submitError`, `formError`, `status`, `submitCount` | `setFieldError({ path, error })`, `setErrors`, `clearErrors`, `setSubmitError` |
| `disabled`, `readOnly` | `setDisabled`, `setReadOnly`, `submissionSucceeded`, `submissionFailed` |

Array fields have `arrayAppend`, `arrayInsert`, `arrayRemove` and `arrayMove`. Paths reach into nested values and arrays, such as `"addresses.0.city"`.
