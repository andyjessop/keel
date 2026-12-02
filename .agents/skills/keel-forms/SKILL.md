---
name: keel-forms
description: "Read this when building or changing a form in a Keel client, including sign-in, settings or editing a resource. It shows how to use @keel/form to initialise values, keep each field connected to its own Redux state, validate fields that depend on each other and submit or cancel through the normal client workflow. Use it when you need to distinguish an incomplete draft, a submission error and a refusal from the server, or to exercise that behaviour through the store."
---

# Forms

Reuse the contract's field limits for validation where the public contract and the form field mean the same thing (the note form takes `NOTE_BODY_MAX` from `@keel-notes/contracts/notes`, and the sign-up form's password rule matches `signUpInput`). A form may be stricter than the server, as the note title's 80 characters are against the contract's 200, but never looser. Drafts may be incomplete while typing. Parse the complete command before submission, and let the server make the authoritative decision.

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

Use `../keel-ds-use/SKILL.md` for the native name, accepted ID, error association and submit-button contract. A DS control may report a proposal while the form keeps its accepted value. Check both the form intention and native FormData where the form uses it.
