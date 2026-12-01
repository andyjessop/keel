# Running the local observation

Work at the app/worktree root. Inspect the project's installed Wrangler help and config; resolve any config-relative paths before changing directory. Build the web workspace with its normal script and confirm the Worker serves that output at the same origin. Check that the selected bindings use local emulators and there are no production service targets or remote bindings. Keep the lockfile and seed version with the observations.

```sh
# Run in the Worker workspace; use the same absolute state path for every command.
run_dir=$(mktemp -d)
state="$run_dir/state"
mkdir -p "$state"
# Supported by the Wrangler this repository pins (4.170.0). Use the same path
# for processes intentionally sharing one run, and a different path for run B.
export WRANGLER_REGISTRY_PATH="$run_dir/registry"
# DB is Notes' D1 binding. Use the app's own binding name.
npx --no-install wrangler d1 migrations apply DB --local --persist-to "$state"
npx --no-install wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to "$state"
```

Read the Ready URL printed by the running process. Open it from the browser or a second terminal. Never assume a fixed port. With multiple service-discovery processes, use the installed Wrangler version's supported separate registry path for each run; verify the resolved destination by making a real call in each environment. Use a private temporary directory per worktree even when Worker names and local binding IDs match. Run migrations/seeds with the same config and persistence path. For a known starting situation copy a closed, synthetic, version-matched Wrangler state directory into the empty run directory. Start each copy on the matching schema and confirm that the independently running environments can read their synthetic seed. Recreate the seed from empty storage if its schema differs. Never copy a running SQLite database or a real user's credentials. Prefer normal product actions or a small documented SQL fixture when the snapshot format changes.

For a headless client start `createAppStore({ origin, fetch, router: createTestRouter() })` using the app’s actual exports (`keel:apps/notes/apps/web/src/store.ts` and `keel:apps/notes/apps/web/src/router.ts`) and a real `fetch`. Nothing in the store's import graph needs a DOM or a bundler, because the modules' styles are imported by `src/app.tsx`. Drive navigation, form intentions and submit. Observe public selectors and the actual Worker request. Node's `fetch` has no cookie jar and sends no `Origin`, so give each actor its own wrapper: keep `Set-Cookie` values, replay them as `Cookie`, and send the Worker's origin as `Origin`, which the Worker's same-origin check requires on every unsafe request. Run the script with `tsx --conditions=@workspace/source` from the web workspace, wait on the store with `subscribe`, and print what the selectors say and which requests were made (`keel:apps/notes/README.md`, "Driving the store without a browser"). Report it as "headless against a real Worker". When the app has live sockets (Notes does: a shared notebook's `/api/notebooks/{id}/live`), the same client uses a real WebSocket with an authenticated connection the app supports, or separate real browser contexts for authenticated sockets. Node's `WebSocket` accepts `{ headers: { cookie, origin } }` as its second argument, which a browser's doesn't, and a Playwright context can be taken offline with `setOffline` (which holds an open socket's frames back rather than closing it) or have its socket dropped with `routeWebSocket`. A run is not complete until a person who has been removed has had their socket closed and their reconnect refused, and a person who stayed has received the next change. A fake network client or seeded success action changes the evidence. Keep the headless entry free from DOM-only imports.

For durability stop the Worker, keep its state, restart with newly allocated ports, rebind the client and sign in again if required. To reset, allocate a new directory from the original seed. Demonstrate isolation by changing A, observing A after restart and observing the original value in B. For rendering changes inspect the actual desktop and phone layouts in the supported themes. No permanent explore command, session daemon or test runner is required.
