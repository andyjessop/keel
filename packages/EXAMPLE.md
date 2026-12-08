You can read this file one section at a time: each section is one package and stands alone.

# The Keel packages

These are the libraries every Keel app runs on. An app made with `scripts/new-app.mjs` owns a copy of each one it needs, in `packages/keel-<name>`, with the package name unchanged. To add one to an existing app:

1. Copy the whole folder, `packages/<name>` here, to `packages/keel-<name>` in the app.
2. Copy the other `@keel/*` packages its section names, in the same way.
3. Check that the app's root `package.json` lists `packages/*` as a workspace, add `"@keel/<name>": "*"` to the workspace that imports it, and run `npm install`.

Nothing in the code needs renaming. Each package's `tsconfig.json` and `biome.json` extend the files two folders up, which a generated app has. The apps' Vite and Vitest configs read the packages' source through the `@workspace/source` condition, so no build step is needed.

Once a package is in an app it is the app's own code. Change it there if the app needs to.

## core

HTTP reads and writes that parse every response with its shared Zod schema (`@keel/core/http`), the request error types (`@keel/core/errors`), what a route needs before its page may show (`@keel/core/resolve`) and the component that renders the current route (`@keel/core/react`).

- **Needs:** `router`. Peers: `@reduxjs/toolkit`, `react`, `react-redux`, `zod`.
- **Test:** `npm run test -w @keel/core`

## router

A Redux-first browser router. The committed route is Redux state, and typed route definitions give typed links, parameters and query strings.

- **Needs:** no other Keel package. Peer: `redux`.
- **Test:** `npm run test -w @keel/router`
- **Read:** [router/README.md](router/README.md)

## form

Forms as ordinary serialisable Redux state: values, field errors, cross-field validation and submission, with selectors and actions as the only interface.

- **Needs:** no other Keel package. Peer: `redux`.
- **Test:** `npm run test -w @keel/form`
- **Read:** [form/README.md](form/README.md)

## ds

The design system: styles for native HTML, themes, and React components for what HTML can't do. The [catalogue](../apps/ds-catalogue/EXAMPLE.md) shows every control.

- **Needs:** no other Keel package. Peers: `react`, `react-dom`, `uplot` (for the charts).
- **Test:** `npm run test -w @keel/ds` runs the browser tests that live in `apps/ds-catalogue`, so it works only in this repository. A generated app's copy has that script removed.
- **Read:** [ds/README.md](ds/README.md)

## live

A WebSocket that delivers whole, revisioned snapshots: the wire format (`@keel/live/wire`), the server's encoders and close codes (`@keel/live/server`) and a client that feeds an RTK Query cache entry and reconnects (`@keel/live/client`).

- **Needs:** `core` (and so `router`). Peers: `@reduxjs/toolkit`, `zod`.
- **Test:** `npm run test -w @keel/live`

## devtools

A recorder for Redux actions and state, with a capture hotkey and, in development, `keel.actions()` and `keel.state()` in the browser console.

- **Needs:** no other Keel package. Peers: `@reduxjs/toolkit`, `zod`.
- **Test:** `npm run test -w @keel/devtools`

## test

The harness for store tests: the app's real store and router in Node, with scripted HTTP (nock) and WebSocket replies.

- **Needs:** `live`, `router`, `devtools` (and so `core`). Dependency: `nock`.
- **Test:** `npm run test -w @keel/test`

## lint

The `keel-lint` command. It checks the import boundaries and Keel rules of a `web`, `worker` or `contracts` workspace. For a web client that includes `copy-in-one-file`, which refuses words written in a component or a route title instead of `src/copy.ts`.

- **Needs:** no other Keel package. Dependency: `typescript`, which reads the source.
- **Test:** `npm run test -w @keel/lint`
