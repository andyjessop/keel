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

For a headless client start `createAppStore({ origin, fetch, router: createTestRouter() })` using the app’s actual exports (`keel:apps/notes/apps/web/src/store.ts` and `keel:apps/notes/apps/web/src/router.ts`) and a real `fetch`. Nothing in the store's import graph needs a DOM or a bundler, because the modules' styles are imported by `src/app.tsx`. Drive navigation, form intentions and submit. Observe public selectors and the actual Worker request. Node's `fetch` has no cookie jar and sends no `Origin`, so give each actor its own wrapper: keep `Set-Cookie` values, replay them as `Cookie`, and send the Worker's origin as `Origin`. The Worker's same-origin check refuses a foreign `Origin` everywhere and requires the header on every unsafe request except sign-up and sign-in, which a browser always sends it on and a non-browser client may omit (`keel:apps/notes/apps/worker/src/modules/session/middleware.ts`). Run the script with `tsx --conditions=@workspace/source` from the web workspace, wait on the store with `subscribe`, and print what the selectors say and which requests were made (`keel:apps/notes/README.md`, "Driving the store without a browser"). Report it as "headless against a real Worker". When the app has live sockets (Notes does: a shared notebook's `/api/notebooks/{id}/live`), the same client uses a real WebSocket with an authenticated connection the app supports, or separate real browser contexts for authenticated sockets. Node's `WebSocket` accepts `{ headers: { cookie, origin } }` as its second argument, which a browser's doesn't, and a Playwright context can be taken offline with `setOffline` (which holds an open socket's frames back rather than closing it) or have its socket dropped with `routeWebSocket`. A run is not complete until a person who has been removed has had their socket closed and their reconnect refused, and a person who stayed has received the next change. A fake network client or seeded success action changes the evidence. Keep the headless entry free from DOM-only imports.

For an MCP entry, sign up in the browser, create a personal access token on the Access tokens page (it is shown once; copy it from the page, don't type it into a command that is logged) and give it to a plain Node script that uses the SDK's `Client` and `StreamableHTTPClientTransport` with an `Authorization: Bearer` header against `<origin>/api/mcp`. That client has no cookie and no `Origin`, which is what the endpoint is for. Keep the browser open on the notebook while it runs, so the change appears on the page without a reload. `npx @modelcontextprotocol/inspector --cli <origin>/api/mcp --transport http --header "Authorization: Bearer $TOKEN" --method tools/list` also works non-interactively; for a revoked token it reports `auth_required`, because it reads a 401 as an OAuth challenge. `docs/evidence/notes-mcp.md` in the Keel repository is one such run.

For durability stop the Worker, keep its state, restart with newly allocated ports, rebind the client and sign in again if required. To reset, allocate a new directory from the original seed. Demonstrate isolation by changing A, observing A after restart and observing the original value in B. For rendering changes inspect the actual desktop and phone layouts in the supported themes. No permanent explore command, session daemon or test runner is required.

## Driving what runs later: logs, cron, queues and the store

Four things behave differently from what a first guess suggests. Each was observed with the Wrangler this repository pins (4.170.0), against a small Worker with a `console.log`, a cron trigger and a delayed Queue message.

**Which log lines you see.** `wrangler dev --log-level` takes `debug`, `info`, `log`, `warn`, `error` or `none`, and each shows its own messages and the more severe ones before it in that list's reverse, so `error` shows only errors and `debug` shows everything. A Worker's `console.log` is at `log`, which is more verbose than `info`, so `--log-level info` hides every `console.log` line while still showing `console.info`, Wrangler's own request lines and errors. If your evidence is a log line your code prints, such as `hold_expiry_sweep released=1`, either leave the level at its default (`log`) or pass `--log-level log` explicitly, or print it with `console.info`. An empty log under `--log-level info` doesn't mean the code didn't run.

**Running a cron trigger on demand.** Start the Worker with `--test-scheduled`, then request the scheduled route once for each run you want:

```sh
curl "$origin/cdn-cgi/handler/scheduled"
# A Worker with several triggers: choose one, with + for each space in the expression.
curl "$origin/cdn-cgi/handler/scheduled?cron=*+*+*+*+*"
```

The request calls the Worker's `scheduled` handler and returns when it has finished (200 on success). `wrangler dev --help` names the older path `/__scheduled`, which also worked on 4.170.0; `/cdn-cgi/handler/scheduled` is the one to use. This is how you observe a sweep, an outbox dispatch or a reclaim without waiting for the schedule. Say in your report that you triggered it by hand, because that shows the handler is correct and says nothing about whether the platform fires it on time.

**The local Queue is in memory.** `--persist-to` keeps D1, R2 and Durable Object storage across a restart, but a message waiting in the local Queue, including one sent with a delay, is lost when the Worker stops. In the probe, a message sent with a 20 second delay was not delivered by the restarted Worker, which ran for 30 seconds on the same state directory. So "the timer message still arrives after a restart" can't be observed locally. What you can observe is the property the design should have anyway: the stored state still says what is true, and the repair path (the cron sweep, run with `--test-scheduled` as above) delivers what the lost message would have. If your promise needs the queue itself to survive a restart, that is a deployed-environment question, and your report should list it as unobserved.

**`keel.actions()` and `keel.state()` exist only in a development build.** `src/main.tsx` installs the `keel` object under `import.meta.env.DEV`, so it is on the page when the web client is served by Vite (`npm run dev` in the web workspace, with `/api` forwarded to the Worker) and absent from the production build that a Worker serves as static assets at its own origin. When you open the page at the Worker's origin you can't read the store that way. Choose one of these, and say which: serve the page with Vite in front of the same Worker (the change is then observable in the browser and in the store), drive the headless client above and print its selectors and requests, or read the network and console panels of the production page, which show the requests and errors but not the actions.

