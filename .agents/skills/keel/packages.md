# Keel packages and libraries

## Keel packages

Each package lives in `keel:packages/<name>`. Its `src/index.ts` (or the entry file listed) is the exact public API, and its README, where it has one, is the full guide. Read those when a skill doesn't cover what you need. Apps import packages only through these entry points; never deep-import a package's `src/`.

| Package | Import from | What it provides | Its own docs |
| --- | --- | --- | --- |
| `@keel/router` | `@keel/router` | `createRouter`, `route`, `createRoute`, query codecs (`q`), `navigateToUrl`, `leave`, `RouteName`, `RouterState`, `Departure`, `TypedRouter`. Route state is a Redux slice. | `keel:packages/router/README.md` |
| `@keel/form` | `@keel/form` | `defineForm`, `FormState`, per-field selectors, validation and submission in middleware. | `keel:packages/form/README.md` |
| `@keel/core` | `@keel/core/http` | `keelBaseQuery`, `KeelRequest`, `RequestError`, `requestError`, `isRequestError`. | `keel:packages/core/src/http.ts` |
| | `@keel/core/errors` | `appFailure`, `userFacingDetail`, `RequestError`. | `keel:packages/core/src/errors.ts` |
| | `@keel/core/resolve` | `defineRequirements`, `createResolver`, `requirement`, `query`, `exists`, `prefetch`, `pending`, `ready`, `redirect`, `failed`, `Resolution`, `FailureReason`. | `keel:packages/core/src/resolve.ts` |
| | `@keel/core/react` | `RouteView`. | `keel:packages/core/src/react.tsx` |
| `@keel/live` | `@keel/live/wire` | Live frame types, `parseLiveWireFrame`, encoders, `LIVE_CLOSE`. Shared by client and server. | `keel:packages/live/src/wire.ts` |
| | `@keel/live/client` | `liveQuery`, `createLiveClient`, `createFakeLiveClient`, `LiveClient`. | `keel:packages/live/src/query.ts` |
| `@keel/design-system` | `@keel/design-system` | Primitives (`Button`, `TextField`, `Textarea`, `Stack`, `Typography`, `Table`, `Badge`, `Alert`, `Empty`, `CopyableCode` and more), `theme.css`, `styles.css`, the layer order and the `--ui-*` tokens. Menus, comboboxes, trees, charts and `DataTable` have their own subpaths. The framework-independent component families have subpaths too, described below the table. | `keel:packages/design-system/README.md`, `docs/contracts.md`, `docs/theme.md` |
| `@keel/test` | `@keel/test` | `createTestHarness`, `TEST_ORIGIN`, `DEFAULT_TIMEOUT_MS`. | `keel:packages/test/src/index.ts` |
| `@keel/devtools` | `@keel/devtools` | `createReduxRecorder`, `installRecorderHotkeys`, `installDevtoolsGlobal` (the `keel` browser global), `actionTypes`. | `keel:packages/devtools/src/index.ts` |
| `@keel/lint` | `keel-lint src` | Rules `module-layout`, `modular-effects`, `module-boundaries`, `no-inline-theme-style`, `no-internal-ui-labels`, `no-location-navigation`. | `keel:packages/lint/src/rules.mjs` |

The design system's component families are a second kind of export, and they are not React components. Each family is listed in `keel:packages/design-system/docs/implementation/status.json` with its state. A family has a behaviour controller at `@keel/design-system/behaviours/<family>`, which exports an `attach` function that takes markup the host has already written. Most families also have an optional custom element at `@keel/design-system/elements/<family>`, which is a browser-only side-effect import that registers one `ui-*` tag. Neither kind imports React, Redux or the store. The package names a family's subpath after the family, with one exception: the modal family lives at `dialog`. Each family's consumer doc is at `keel:packages/design-system/docs/components/<family>.md`. The Keel apps in this repository import only the design system's root entry and stylesheets, so the skills describe the families and point at their docs rather than teaching code for them.

The packages ship TypeScript source, not built files, apart from the router and form, which also build to `dist/`. Apps compile them with Vite and Vitest, using the `@workspace/source` resolve condition, as in `keel:apps/starter/vite.config.ts`.

## How an app gets Keel

An app adds the Keel repository as a git submodule at `keel/`, pinned to one commit, and lists `keel/packages/*` in its npm workspaces. The submodule's commit is the app's Keel version. Upgrading Keel means moving the submodule to a new commit and following that commit's skills. There is no package registry involved.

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
