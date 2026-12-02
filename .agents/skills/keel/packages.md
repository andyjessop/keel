# Keel packages and libraries

## Keel packages

Each package lives in `keel:packages/<name>`. Its `src/index.ts` (or the entry file or export map listed) is the exact public API, and its README, where it has one, is the full guide. Read those when a skill doesn't cover what you need. Apps import packages only through these entry points; never deep-import a package's `src/`.

| Package | Import from | What it provides | Its own docs |
| --- | --- | --- | --- |
| `@keel/router` | `@keel/router` | `createRouter`, `route`, `createRoute`, query codecs (`q`), `navigateToUrl`, `leave`, `RouteName`, `RouterState`, `Departure`, `TypedRouter`. Route state is a Redux slice. | `keel:packages/router/README.md` |
| `@keel/form` | `@keel/form` | `defineForm`, `FormState`, per-field selectors, validation and submission in middleware. | `keel:packages/form/README.md` |
| `@keel/core` | `@keel/core/http` | `keelBaseQuery`, `KeelRequest`, `newCommandId`, `RequestError`, `requestError`, `isRequestError`. | `keel:packages/core/src/http.ts` |
| | `@keel/core/errors` | `appFailure`, `userFacingDetail`, `isOutcomeUncertain`, `RequestError`. | `keel:packages/core/src/errors.ts` |
| | `@keel/core/resolve` | `defineRequirements`, `createResolver`, `requirement`, `query`, `exists`, `prefetch`, `pending`, `ready`, `redirect`, `failed`, `Resolution`, `FailureReason`. | `keel:packages/core/src/resolve.ts` |
| | `@keel/core/react` | `RouteView`. | `keel:packages/core/src/react.tsx` |
| `@keel/live` | `@keel/live/wire` | The wire format as Zod schemas split by direction (`liveClientFrame`, `liveServerFrame`), `parseLiveClientFrame`, `parseLiveServerFrame`, `encodeLiveMore`, `encodeLiveError`, `LIVE_CLOSE`, the frame size limits. Imports only `zod`, so browser, Node and Workers can all use it. | `keel:packages/live/src/wire.ts` |
| | `@keel/live/server` | For a Worker or Durable Object that publishes a resource: `encodeLiveSnapshotFrame(schema, revision, data)`, which validates `data` against the feature schema, plus `parseLiveClientFrame`, `encodeLiveError` and `LIVE_CLOSE`. No Node APIs. | `keel:packages/live/src/server.ts` |
| | `@keel/live/client` | `liveQuery`, `createLiveClient`, `createFakeLiveClient`, `LiveClient`. | `keel:packages/live/src/query.ts` |
| `@keel/ds` | `@keel/ds/<control>` | One public subpath per control, import by the module that defines it: `@keel/ds/button`, `@keel/ds/text-field`, `@keel/ds/table`, `@keel/ds/empty`, `@keel/ds/remote-picker` and so on. Native HTML and CSS controls, presentation components, interactive widgets and compositions. The stylesheets are `@keel/ds/styles.css` (everything), `@keel/ds/native.css` (native elements only), `@keel/ds/theme.css` (tokens) and the theme packs `@keel/ds/themes/default.css`, `tide.css` and `macchiato.css`. There is no root barrel. | `keel:packages/ds/package.json` (the export map), `keel:packages/ds/README.md`, `keel:docs/ds/contributing.md` |
| `@keel/test` | `@keel/test` | `createTestHarness`, `TEST_ORIGIN`, `DEFAULT_TIMEOUT_MS`. | `keel:packages/test/src/index.ts` |
| `@keel/devtools` | `@keel/devtools` | `createReduxRecorder`, `installRecorderHotkeys`, `installDevtoolsGlobal` (the `keel` browser global), `actionTypes`. | `keel:packages/devtools/src/index.ts` |
| `@keel/lint` | `keel-lint --runtime web src` (also `--runtime worker` and `--runtime contracts`; web is the default) | Web rules `module-layout`, `modular-effects`, `module-boundaries`, `no-inline-theme-style`, `no-internal-ui-labels`, `no-location-navigation`. For every runtime, `runtime-boundary` (web and Worker never import each other; server-only libraries stay out of web, React and Redux out of the Worker) and, for contracts, `contracts-imports` (no Hono, Drizzle, Wrangler or Cloudflare types, React, Redux, XState, Node built-ins, app code or files outside `src`). The Worker also gets `module-boundaries`. | `keel:packages/lint/src/rules.mjs` |

`@keel/ds` is CSS first: native HTML styled by CSS, small React components for markup and props, and a few interactive widgets (menus, comboboxes, dialogs, tabs, trees, charts) for what HTML cannot do. Its export map is the list of what exists, and `keel:apps/ds-catalogue` renders every control with a running example and a bookmarkable address (`npm run dev -w @keel/ds-catalogue`). Import each control from the subpath of the module that defines it, and load `@keel/ds/styles.css` once in `src/app.tsx`. `../keel-ds-use/SKILL.md` explains how to use a control in a screen and `../keel-ds-contribute/SKILL.md` how to change the package. The package has no `src/index.ts`, so the "entry file" rule at the top of this page means its export map.

The packages ship TypeScript source, not built files, apart from the router and form, which also build to `dist/`. Apps compile them with Vite and Vitest, using the `@workspace/source` resolve condition, as in `keel:apps/starter/apps/web/vite.config.ts`.

## How an app gets Keel

An app adds the Keel repository as a git submodule at `keel/`, pinned to one commit, and lists `keel/packages/*` in its npm workspaces. The submodule's commit is the app's Keel version. Use that same revision for the starter, the examples and the skills. Upgrading Keel means moving the submodule to a new commit and following that commit's skills. There is no package registry involved.

## Worker and contracts workspaces

The contracts workspace is browser-safe: it exports each feature's Zod values through package subpaths (`@keel-notes/contracts/notes`) and imports only `zod`. The Worker workspace creates the Hono and `@hono/zod-openapi` application and the MCP SDK server in its own composition code, and nowhere else. `keel-lint --runtime worker` and `--runtime contracts` enforce that. Keep Node-only helpers and verification tooling out of both bundles.

| Library | Used in | Used for |
| --- | --- | --- |
| Hono 4 and `@hono/zod-openapi` | Worker | Routes whose shared schemas generate the OpenAPI document. |
| Drizzle ORM and drizzle-kit | Worker | All application SQL on D1 and on a Durable Object's SQLite, and the generated migrations. |
| Better Auth | Worker | Accounts and sessions over D1. |
| `@modelcontextprotocol/sdk` | Worker | The MCP server over Streamable HTTP. |
| Wrangler and `@cloudflare/workers-types` | Worker | Local runtime, bindings (D1, R2, Queues, Durable Objects, cron) and their types. |
| Zod 4 | Contracts, Worker, web | The one definition of each public shape. |
| XState 5 | Worker, when a lifecycle needs it | The convention in `../keel-backend-state/SKILL.md`. No app workspace uses it. The repository's root `package.json` has it as a dev dependency (exact version 5.33.4), for the executable example in `keel:.agents/skills/keel-backend-state/examples` that `npm run check:examples` runs. An app that adds a machine pins the same tested version in its Worker. |

## Third-party libraries

| Library | Used for |
| --- | --- |
| React 19 | Rendering only, in `StrictMode`. |
| react-redux 9 | `Provider` and the hooks wrapped in `src/hooks.ts`. |
| Redux 5 and Redux Toolkit 2 | The store, `createSlice`, `combineReducers`, `createAsyncThunk`, `createListenerMiddleware`, `createSelector`, RTK Query. Import `createApi` from `@reduxjs/toolkit/query/react` to get hooks. |
| Zod 4 | Parsing everything that crosses a trust boundary. |
| Vite 8 | Dev server and build. |
| Vitest 4 | All app tests, in Node. |
| Nock 14 | HTTP interception in store tests, through the harness. |
| Testing Library and happy-dom | Component unit tests only. Store tests never use them. |
| TypeScript 5.9 | Strict mode. |
| Biome 2 | Formatting and linting. |

Don't add a second router, form library, design kit, state library, i18n library, formatter or package manager. Use npm. Format dates and numbers with the platform `Intl` APIs.
