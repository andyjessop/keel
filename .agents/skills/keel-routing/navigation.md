# Navigation

## Navigating from code

Every in-app route change is a dispatched action. Route names, params and query values are all type-checked.

```ts
dispatch(router.navigate("notes.detail", { params: { noteId: id } }));
dispatch(router.replace("notes", { query: { sort: "title" } }));        // replaces the history entry
dispatch(router.navigateToUrl("/notes?sort=title"));                     // a raw path, as if typed
```

`navigate` and `replace` return a promise of `"committed"`, `"blocked"` or `"superseded"`. `navigateToUrl` is for paths you hold as text, such as a `returnTo` value. Check a `returnTo` is a path on this app (it starts with `/` and not `//`) before following it, as `safeReturnTo` in `keel:apps/notes/apps/web/src/modules/session/redux.ts` does.

Never assign `window.location` or call `location.assign` or `location.replace`. The `no-location-navigation` lint rule fails if you do. Leave the app with `router.leave` instead (below).

## Leaving the app

Some work needs a whole new document rather than a route change:

- **The signed-in user changed**, after signing in or out, deleting the account, or the server reporting a different account. A fresh document discards the store, every cached response and socket, and any third-party scripts.
- **The server returned a URL to hand a result to**, such as an OAuth consent result for `claude://…` or an external `https://` address.
- **A download**, from another origin or from this one when the response is a file the browser saves (`Content-Disposition: attachment`) rather than a page. Notes' attachment rows do this: the link keeps the real address, so it can be copied or opened in a new tab, and a plain left-click is prevented and dispatches `router.leave(href)` (`keel:apps/notes/apps/web/src/modules/attachments/react/attachment-row.tsx`); its component test asserts `state.router.departure`. The Worker checks membership again on every request, whichever way the address is followed.
- **An external page** such as a billing portal.

Dispatch `router.leave` with the URL:

```ts
thunkApi.dispatch(router.leave(router.href("signIn"), { history: "replace" }));
dispatch(router.leave(response.redirectUrl));       // history defaults to "push"
```

Any URL works: absolute, relative (resolved against the document's base URI), or a custom scheme. The router's middleware records it in `state.router.departure` as `{ url, history }`, with the URL as you passed it, then loads it: `"push"` adds a history entry, so Back returns to the app, and `"replace"` doesn't. Use `"replace"` when the page being left shouldn't be returned to, such as after signing out. `leave` doesn't run guards or change the current route. A custom scheme or a download can leave the page in place, so don't treat `departure` as proof that the page has gone.

The notes example signs out this way: `signOut` in `keel:apps/notes/apps/web/src/modules/session/redux.ts` sends the request, records a failure with `appFailure` if it fails, and otherwise leaves for the sign-in page with `"replace"`.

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

The notes example's "sorts by title when asked" test in `keel:apps/notes/apps/web/src/modules/notes/notes.store.test.ts` does this end to end.

The harness's router has no browser, so `router.leave` loads nothing. Assert the departure in state instead; the `@@keel/router/LEAVE` action also shows in `app.actions()`:

```ts
app.dispatch(signOut());
await app.expectState((state) => {
  expect(state.router.departure).toEqual({ url: "/sign-in", history: "replace" });
});
```

The "signing out" tests in `keel:apps/notes/apps/web/src/modules/session/session.store.test.ts` prove both the departure and the failure that keeps the user on the page.
