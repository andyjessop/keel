# Mutations

## A mutation

```ts
archiveNote: build.mutation<undefined, { id: string }>({
  query: ({ id }) => ({ path: `/api/notes/${encodeURIComponent(id)}/archive`, method: "POST" }),
}),
createNote: build.mutation<Note, { title: string; body: string }>({
  query: (body) => ({ path: "/api/notes", method: "POST", body, schema: noteSchema }),
}),
```

These are from `keel:apps/notes/apps/web/src/modules/notes/redux/catalogue.ts`. `archiveNote` expects an empty response, so it has no schema. `createNote` returns the new note, so it parses it.

By default the base query generates a key for each dispatch and reuses it for its own network retries. In the full-stack client a caller may supply `commandId` on the Keel request to preserve an intention across dispatches. For a journey that promises retry after reconnect, save the validated intent and key before sending. On reconnect, restore them in the same authenticated account, check the supported retry window and dispatch the original intent. A fresh edit gets a new key.

```ts
// Full-stack target. RenameInput and receipt come from the contracts workspace.
renameNote: build.mutation<z.infer<typeof receipt>, RenameInput>({
  query: ({ noteId, expectedRevision, title, commandId }) => ({
    method: "POST",
    path: `/api/notes/${encodeURIComponent(noteId)}/rename`,
    commandId,
    body: { expectedRevision, title },
    schema: receipt,
  }),
}),
```

## CSRF

When `keelBaseQuery` has a `csrf` option, every mutation sends the token, and a mutation with no token fails with status 401 before anything is sent. A mutation that runs before there is a session, such as signing in, sets `csrf: false` on its request:

```ts
signIn: build.mutation<Session, { email: string; password: string }>({
  query: (body) => ({ path: "/api/session", method: "POST", body, csrf: false, schema: sessionSchema }),
}),
```

## Keeping the cache right after a mutation

Choose one approach per mutation:

- **Let a live query deliver it.** When the data is live (`../keel-live/SKILL.md`), the server pushes the change, and the mutation needs nothing more. The notes example does this.
- **Invalidate tags** when the server's response doesn't contain everything that changed. RTK Query refetches the queries that provided those tags.
- **Update the cache directly** with `updateQueryData` in `onQueryStarted` when the response contains the new state and a refetch would be wasteful.
- **Optimistic update** only when the user benefits from instant feedback and the failure case is clear. Apply the change in `onQueryStarted` and undo it with the patch's `undo()` when the request fails. Write a store test for the failure path.

## Dispatching a mutation

For a single request whose status nothing else needs, use the mutation hook in the component that owns the button:

```tsx
const [archive, { isLoading }] = useArchiveNoteMutation();
<Button disabled={isLoading} onClick={() => void archive({ id })}>Archive</Button>
```

When the mutation is part of a workflow, or other components need its status, use a thunk and keep the status in the module's slice (`../keel-state/effects.md`), as `archiveNote` does. From a form's `onSubmit`, dispatch it as `keel:apps/notes/apps/web/src/modules/notes/redux/editor.ts` does (`../keel-forms/forms.md`).

## Errors

A failed mutation rejects with a `RequestError`. Put it into state with `appFailure(error, "The note could not be archived.")`, never its raw fields (`../keel-errors/SKILL.md`). Test the failure path with a problem-document response (`../keel-store-tests/server-responses.md`), and assert the message the user sees.
