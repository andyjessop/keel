# Mutations

## A mutation

```ts
createNote: build.mutation<CreateReceipt, { title: string; body: string; commandId: string }>({
  query: ({ commandId, ...body }) => ({
    path: "/api/notes", method: "POST", body, commandId, schema: createReceipt,
  }),
}),
```

This is from `keel:apps/notes/apps/web/src/modules/notes/redux/catalogue.ts`. `createReceipt` is the success shape the Worker and the client share, imported from `@keel-notes/contracts/notes`. A mutation that answers 204 sets `empty: true` instead of a `schema`.

## Command identity

The base query sends the request's `commandId` as its `idempotency-key`, and makes a fresh one when the request has none. The key stands for one intent of the user's. So:

- A new intent gets a new key. The caller makes it with `newCommandId()` from `@keel/core/http` at the moment the user commits to the action, and passes it as `commandId`.
- A replay of the same intent passes the same key. That is only right when the outcome was uncertain (`isOutcomeUncertain` in `@keel/core/errors`: no reply, any 5xx or a timeout, or a success the client couldn't read), because then the server may already have done the work and will answer with the original result.
- A refusal is a definite answer, so the next attempt is a new intent with a new key.
- Editing what was being sent is a new intent too, even if the last attempt was uncertain.

Keep the key where the intent lives, in the slice that holds the draft (or, for an action on a row, the action's status, as `archiveNote` does along with the revision it sent), so a retry button can read it. That is memory only: a reload forgets the key. A journey that promises a retry after a reload must save the validated intent and its key for as long as the server replays receipts (`keel:apps/notes/apps/worker/src/modules/notes/commit.ts` does, and the Notes Worker keeps every receipt for now), and restore both in the same signed-in account before dispatching the original intent again. The Notes client doesn't do this yet. `keel:apps/notes/apps/web/src/modules/notes/redux/editor.ts` shows the whole sequence, and `keel:apps/notes/apps/web/src/modules/notes/notes.store.test.ts` proves it: one request for two clicks, the same key on a retry after a lost reply, and a new key after an edit.

## A file: three requests, two identities

Sending a file is not one mutation. Notes' attachments (`keel:apps/notes/apps/web/src/modules/attachments/redux/catalogue.ts` and `uploads.ts`) are three: a command that reserves room (`reserveAttachment`, with a `commandId`), the bytes themselves (`uploadAttachmentBytes`, `bytes: file`, no identity because sending the same bytes again ends in the same place), and a command that makes it ready (`finaliseAttachment`, with its own `commandId`). One choice of a file is one intent, so both command ids are made when the file is chosen and kept in the slice, with the reservation the server returned and whether the bytes got there. A failure whose outcome is uncertain keeps all of it, so "Try again" replays the same commands and carries on from the step that stopped. A refusal is a definite answer: the next attempt is a new intent, with new command ids and a new reservation. The `File` is not state, because it can't be serialised; it waits in a module-level map under the upload's id, and the slice holds only what the file is called, how big it is and its hash.

## CSRF

When `keelBaseQuery` has a `csrf` option, every mutation sends the token, and a mutation with no token fails with status 401 before anything is sent. A mutation that runs before there is a session, such as signing in, sets `csrf: false` on its request:

```ts
signIn: build.mutation<Session, SignInInput>({
  query: (body) => ({ path: "/api/session", method: "POST", body, csrf: false, schema: session }),
}),
```

## Keeping the cache right after a mutation

Choose one approach per mutation:

- **Let a live query deliver it.** When the data is live (`../keel-live/SKILL.md`), the server pushes the change, and the mutation needs nothing more.
- **Invalidate tags** when the server's response doesn't contain everything that changed. RTK Query refetches the queries that provided those tags.
- **Update the cache directly** with `updateQueryData` when the response contains the new state and a refetch would be wasteful. The notes example does this after an archive, removing the note from the loaded list (`archiveNote` in `keel:apps/notes/apps/web/src/modules/notes/redux/catalogue.ts`).
- **Load again by hand** when the response says only that it worked. After a create, `createNote`'s `onQueryStarted` re-requests the first page of a list that is already loaded.
- **Optimistic update** only when the user benefits from instant feedback and the failure case is clear. Apply the change in `onQueryStarted` and undo it with the patch's `undo()` when the request fails. Write a store test for the failure path.

## Dispatching a mutation

For a single request whose status nothing else needs, use the mutation hook in the component that owns the button:

```tsx
const [archive, { isLoading }] = useArchiveNoteMutation();
<Button disabled={isLoading} onClick={() => void archive({ id })}>Archive</Button>
```

When the mutation is part of a workflow, or other components need its status, use a thunk and keep the status in the module's slice (`../keel-state/effects.md`), as `archiveNote` does. From a form's `onSubmit`, dispatch it as `keel:apps/notes/apps/web/src/modules/notes/redux/editor.ts` does (`../keel-forms/forms.md`).

## Errors

A failed mutation rejects with a `RequestError`. Put it into state with `appFailure(error, "The note could not be archived.")`, never its raw fields (`../keel-errors/SKILL.md`). Test the failure path with a problem-document response (`../keel-store-tests/server-responses.md`), and assert the message the user sees. A failure with an uncertain outcome is not a refusal: keep the draft and offer a retry that reuses the key.
