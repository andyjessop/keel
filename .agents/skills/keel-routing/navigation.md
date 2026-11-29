# Navigation

## Navigating from code

Every in-app route change is a dispatched action. Route names, params and query values are all type-checked.

```ts
dispatch(router.navigate("notes.detail", { params: { noteId: id } }));
dispatch(router.replace("notes", { query: { sort: "title" } }));        // replaces the history entry
dispatch(router.navigateToUrl("/notes?sort=title"));                     // a raw path, as if typed
```

`navigate` and `replace` return a promise of `"committed"`, `"blocked"` or `"superseded"`. `navigateToUrl` is for paths you hold as text, such as a `returnTo` value. Check a `returnTo` is a path on this app (it starts with `/` and not `//`) before following it, as `safeReturnTo` in `keel:apps/notes/src/modules/session/redux.ts` does.

Never assign `window.location` or call `location.assign` or `location.replace` for an in-app route. The `no-location-navigation` lint rule fails if you do. To leave the app (for example to an OAuth provider), use a function passed in through the store's `extra`, so tests can replace it.

## Changing the query on the current route

Filters, sorting, pagination and tabs belong in the query, so they can be shared and survive a reload. Change them with `patchQuery`:

```ts
dispatch(router.patchQuery("notes", { sort: "title" }));
dispatch(router.patchQuery("notes", { sort: undefined }));                      // undefined resets to the default
dispatch(router.patchQuery("notes", { sort: "title" }, { history: "push" }));   // when Back should undo it
```

`patchQuery` replaces the history entry by default, keeps params, hash and every query value you don't mention, and only works when that route is committed. It doesn't rerun guards. Never copy a query value into a slice; select it from `state.router.current.query`.

## Links

Build hrefs with `router.href`, so middle-click, copy-link and screen readers work:

```tsx
<a href={router.href("notes.detail", { params: { noteId: id } })}>{title}</a>
```

The router intercepts ordinary left-clicks on same-origin links that match a route. It leaves modified clicks, downloads, external links, `rel="external"` and targets other than `_self` to the browser.

## Links inside clickable rows

The router only sees a click that reaches the document. Inside a row that is itself clickable, stop the row's handler from firing and navigate yourself:

```tsx
<a
  href={router.href("notes.detail", { params: { noteId: id } })}
  onClick={(event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    dispatch(router.navigate("notes.detail", { params: { noteId: id } }));
  }}
>
```

Never call `stopPropagation()` on an in-app link without also calling `preventDefault()` and dispatching the navigation.

## Confirming unsaved changes

This is the one use of a router guard in Keel. Add `shouldNavigate` to the route that holds the form, and refuse the navigation while the form is dirty and the user hasn't confirmed:

```ts
noteEditor: route("/notes/:noteId/edit", {
  shouldNavigate: ({ state }) => !selectEditorDirty(state) || selectLeaveConfirmed(state),
}),
```

The guard reads state only. The confirmation dialog is ordinary state in the module, opened by a listener on `router.actionTypes.navigationBlocked`. Guards never load data or decide access; that is route resolution's job.

## Testing navigation

Navigate with the harness, dispatch what the UI would, and assert the committed route:

```ts
await app.navigate("notes");
app.dispatch(router.patchQuery("notes", { sort: "title" }));
expect(app.getState().router.current?.query).toEqual({ sort: "title" });
```

The notes example's "sorts by title when asked" test in `keel:apps/notes/src/modules/notes/notes.store.test.ts` does this end to end.
