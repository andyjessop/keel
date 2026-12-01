---
name: keel-forms
description: Builds forms in a Keel application with @keel/form, covering defining a form and wiring it into the store, field components that each select their own state, synchronous and dependency-aware validation, submission with abort signals and user-facing errors, loading initial values from server data, and store tests for forms. Use only in a Keel application (one that depends on @keel/core) whenever the app collects input from the user.
---

# Forms

## When you need this

Use this skill whenever the app collects input: sign-in, settings, creating or editing a resource, search boxes with more than one field. Load `../keel/SKILL.md` first if you haven't.

Form state is application state, so it lives in the store: values, dirty and touched flags, validation results and submission status. `@keel/form` provides it. There are no form hooks or components. React reads fields with `useAppSelector` and sends changes with `dispatch`.

The package's full guide is `keel:packages/form/README.md`, and its exact API (every action, selector and config option) is `FormConfig`, `FormActions` and `TargetedFormSelectors` in `keel:packages/form/src/index.ts`. The notes example has two forms: sign-in in `keel:apps/notes/apps/web/src/modules/session/redux.ts` and the note editor in `keel:apps/notes/apps/web/src/modules/notes/redux/editor.ts`.

## Rules

- **K-11** Forms use `@keel/form`, and each field component selects its own state. A component-local copy of form state is never allowed, even for performance.
- **K-02** Field components select their own value, error and touched flag; the form component doesn't pass them down.
- **K-12** Submission failures become user-facing copy.

## Tasks

| Task | Read |
| --- | --- |
| Define a form, wire it into the store, write its field components | `forms.md` |
| Load initial values from server data, or reset a form | `forms.md` |
| Write validation, including rules that depend on other fields | `validation.md` |
| Submit, and show submission errors | `forms.md` |
| Test typing, validation and submission | `testing.md` |

## Review checklist

- The form is defined with `defineForm`, and its reducer and middleware are in the store.
- Each field component selects only its own value, error and touched flag.
- No field value is held in React state.
- Field rules are in `fields`, and a form whose fields should validate on their own sets `dependencies`.
- Submission runs in `onSubmit`, aborts its request when the signal fires, and returns failures as `{ submitError }` through `appFailure`.
- Inputs are controlled with `value`, not `defaultValue`.

## Done

Prove the form's behaviour with `testing.md`, then verify with `../keel-verify/SKILL.md`, typing into the real form in the browser.
