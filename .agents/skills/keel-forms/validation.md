# Validation

## When it runs

`validateOn` lists the events that validate: `"change"`, `"blur"` and `"submit"`. A common choice is `["blur", "submit"]`, so users aren't told off while they type, as the sign-in form does. Add `"change"` for fields where instant feedback helps, and debounce it:

```ts
validateOn: ["change", "blur", "submit"],
validationDebounceMs: { change: 150 },
```

## Field rules

Put each field's rule in `fields`. A rule receives the field's value and a context with all `values`, and returns an error message or `undefined`. Messages are user-facing copy: say what to do, not what's wrong with the data.

```ts
fields: {
  email: (value) => (value.includes("@") ? undefined : "Enter your email address."),
  password: (value) => (value.length > 0 ? undefined : "Enter your password."),
},
```

There is also a form-level `validate`, which receives all the values and returns `{ errors, formError }`. Use it only for errors that belong to the whole form. It runs on every validation, so it can't be limited to one field.

## Validating only what changed

Without `dependencies`, every validation run checks every field. With it, a change or blur validates only the field that changed and the fields that depend on it, and keeps every other field's current error. Submit still validates everything. List each field's dependencies:

```ts
dependencies: { confirmPassword: ["password"] },
fields: {
  password: (value) => (value.length < 12 ? "Use at least 12 characters." : undefined),
  confirmPassword: (value, { values }) => (value === values.password ? undefined : "The passwords don't match."),
},
```

Changing `password` then runs the `password` and `confirmPassword` rules, and changing any other field runs only its own rule. Use `dependencies: {}` when no field depends on another but you still want each change to validate only its own field, as the note editor does. The package's test "dependencies limit change validation to the changed field and its dependents" in `keel:packages/form/test/form.test.mjs` shows the exact behaviour.

## Server-side validation

The server has the final say. When a submission fails with a problem document that names fields, return them from `onSubmit` as `{ errors: { title: "..." } }` with user-facing messages. Keep the form's own rules for what the client can check before sending. Never duplicate server rules that need server data (such as "this name is taken") as client rules.
