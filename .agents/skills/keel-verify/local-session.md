# Running the local observation

Work at the app/worktree root. Inspect the project's installed Wrangler help and config; resolve any config-relative paths before changing directory. Build the web workspace with its normal script and confirm the Worker serves that output at the same origin. Check that the selected bindings use local emulators and there are no production service targets or remote bindings. Keep the lockfile and seed version with the observations.

```sh
# Run in the Worker workspace; use the same absolute state path for every command.
run_dir=$(mktemp -d)
state="$run_dir/state"
mkdir -p "$state"
# Supported by the inspected Wrangler 4.164.0. Use the same path for
# processes intentionally sharing one run, and a different path for run B.
export WRANGLER_REGISTRY_PATH="$run_dir/registry"
# When this app uses D1, replace DB with its actual local binding.
npx --no-install wrangler d1 migrations apply DB --local --persist-to "$state"
npx --no-install wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to "$state"
```

Read the Ready URL printed by the running process. Open it from the browser or a second terminal. Never assume a fixed port. With multiple service-discovery processes, use the installed Wrangler version's supported separate registry path for each run; verify the resolved destination by making a real call in each environment. Use a private temporary directory per worktree even when Worker names and local binding IDs match. Run migrations/seeds with the same config and persistence path. For a known starting situation copy a closed, synthetic, version-matched Wrangler state directory into the empty run directory. Start each copy on the matching schema and confirm that the independently running environments can read their synthetic seed. Recreate the seed from empty storage if its schema differs. Never copy a running SQLite database or a real user's credentials. Prefer normal product actions or a small documented SQL fixture when the snapshot format changes.

For a headless client start `createAppStore({ origin, router: createTestRouter() })` using the app’s actual exports, real fetch and real WebSocket. Drive navigation, form intentions and submit. Observe public selectors and the actual Worker request. Node fetch does not supply a browser cookie jar. Give each actor its own cookie-aware fetch and an authenticated connection mechanism supported by the app, or use separate real browser contexts for authenticated sockets. A fake network client or seeded success action changes the evidence. Keep the headless entry free from DOM-only imports.

For durability stop the Worker, keep its state, restart with newly allocated ports, rebind the client and sign in again if required. To reset, allocate a new directory from the original seed. Demonstrate isolation by changing A, observing A after restart and observing the original value in B. For rendering changes inspect the actual desktop and phone layouts in the supported themes. No permanent explore command, session daemon or test runner is required.
