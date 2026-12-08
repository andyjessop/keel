# Keel

Keel is a framework for building single-page React applications in which the Redux store holds everything the application knows, and React only draws it. It is built for AI agents to work in as much as for people: an agent can find where anything lives, change it in the one right place, and prove the change works, without guessing.

**This repository is the Keel examples.** It holds working code to copy from, indexed by capability in [EXAMPLES.md](EXAMPLES.md). An app takes its own copy of the code and owns it from then on. The framework is free and open source under the [MIT licence](LICENSE). The agent skills that explain how to build with it are hosted on Skillfiles: [download them](https://app.skillfiles.dev/dashboard/public/5ee8e72d-2192-40ff-b3bd-89ea2b5e688e) (see [The skills](#the-skills)).

This README explains the ideas and how the parts fit together.

## Contents

1. [Why the name](#why-the-name)
2. [Why Keel is built for agents](#why-keel-is-built-for-agents)
3. [The idea](#the-idea)
4. [What is in this repository](#what-is-in-this-repository)
5. [How an application fits together](#how-an-application-fits-together)
6. [Using Keel in an application](#using-keel-in-an-application)
7. [The skills](#the-skills)
8. [Working on this repository](#working-on-this-repository)

## Why the name

A keel is the spine along the bottom of a hull that everything else is built onto. In this framework the store plays that part: routes, forms, server data and UI state all hang from it, and React is the superstructure on top.

## Why Keel is built for agents

An agent working on an application has three hard problems. It has to find where things are, in code it didn't write. It has to make a change that fits the code around it. And it has to know, rather than hope, that the change works. Most frameworks leave all three to judgement. Keel gives each one a mechanical answer.

### Nothing has two possible homes

In most React apps, the same piece of state could live in a component, a context, a store or the URL, and data could be fetched in an effect, a loader or a hook. Each choice is reasonable on its own, so a codebase ends up with all of them, and an agent has to read widely to find out which one this feature used.

Keel removes the choice. Every kind of thing has exactly one place:

| You are looking for | It is in |
| --- | --- |
| What a URL shows | `src/router.ts` names the route, `src/pages.ts` names its page, `src/requirements.ts` names what it needs first |
| A piece of state | The slice key in `src/store.ts`, which names the module that owns it |
| A server request | An endpoint injected by the module that owns that data |
| Something that "just happens" | A listener in the owning module's middleware, listed in `src/store.ts` |
| What one module offers another | That module's `public.ts`, and nothing else |
| Shareable view state (sorting, filters, tabs) | The route's query |
| The words a person reads | `src/copy.ts`, in the area of the module or root concern that shows them |

An agent follows these paths instead of searching (the `keel` skill, "Find your way around"). Because the answer is always the same, the agent also knows where its own change goes before it writes a line.

### Strict rules keep every part the same shape

Keel has twenty-eight numbered rules, K-01 to K-28, in the `keel` skill. K-01 to K-15 govern the client, and so does K-28: the words a person reads in the web client live in `src/copy.ts`. K-16 to K-27 govern the rest of the stack: one outcome across the layers, shared contracts, one owner for each invariant, storage, authentication and revocation, replayable commands, events, HTTP and MCP surfaces, backend state machines and verification in a running environment. They are strict on purpose. Strictness is what makes an agent's code look like the code already there, and what makes a review a matter of checking rules instead of weighing taste.

The rules that can be checked by a machine are: `@keel/lint` fails the build when a module imports another's private files, when modules import each other in a cycle, when a thunk or listener sits outside a module, when a file is misnamed, when a design value is set inline, when an internal error code appears in the UI, when code navigates through `window.location` (leaving the app for another document goes through `router.leave`), or when words are written in a component or a route title instead of `src/copy.ts` (JSX text, literal children and literal text attributes; a message written in Redux is left to review). TypeScript enforces more: every route has a page, navigation arguments match the route, and server responses are parsed by a schema rather than cast. What is left for review cites rule numbers, so a finding is "breaks K-02 at `note-list.tsx:14`", not an opinion.

### Any behaviour can be tested in seconds, without a browser or a server

All behaviour lives in the store, so the whole application runs in Node. A store test builds the app's production store with its real router, answers HTTP with Nock and live sockets with a fake client, navigates to a route, dispatches what the UI would dispatch, and waits for the state the user should see. There is no browser, no server and no mock store, and a test runs in milliseconds.

That makes an integration test cheap enough to write on the fly. When an agent wants to know what happens if a note the user has open stops being readable, it doesn't have to reason through the code. It writes the scenario and runs it:

```ts
it("what happens when the server says the note is gone?", async () => {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
  app.http.get("/api/notes").reply(200, notes);
  app.http.get("/api/notes/n1").reply(...problem(404, "not_found", "That note doesn't exist."));

  await app.navigate("notes.detail", { params: { noteId: "n1" } });

  await app.expectState((state) =>
    expect(selectRouteResolution(state)).toMatchObject({ status: "failed", reason: "not-found" }),
  );
});
```

The harness is built so that failures explain themselves:

- **A request the test didn't set up fails the test, naming the request,** such as `GET /api/notes`. A missing response can't quietly turn into a network error. Only the test whose store made the request is blamed, and a finished test's store can no longer reach the network.
- **A response the test set up that the app never asked for fails the test too,** so a test can't pass before the request it set up has happened.
- **When state never reaches what the test expects,** the error lists the last thirty actions the store saw, in order. That is usually enough to see where the flow went wrong.
- **`app.actions()` and `app.capture()` return everything the store saw during the test:** each action with its payload, and the final state, in the same format as a browser capture.

The `keel-store-tests` skill is the full guide, and `apps/notes` has a store test for every part of the framework.

### Real browser sessions can be read as data

Some bugs only show up in a real browser, in a real sequence of clicks. In a development build, Keel puts the store's history on `window`, so an agent driving a browser can read it directly:

```js
keel.actions()   // every action the store has seen, oldest first
keel.capture()   // JSON Lines: each action with its payload, then the current state
keel.state()     // the store's current state
```

After signing in and opening a note in the example app, `keel.actions()` reads as the story of the session: the signed-out session check is rejected and the router redirects to sign in; the sign-in form's fields change and validate; the sign-in request succeeds; the API cache is reset; the route's requirements start again; the live notes arrive; and the router commits the note's page. An agent doesn't have to infer what happened from the screen. It reads it.

The same recorder is on keyboard shortcuts for people (Alt+Shift+R to record, Alt+Shift+C to copy), and it redacts values that look like secrets, including secret parameters in URLs such as a reset link's `?token=`. A capture records the route, the actions in order and the state at each point, so it translates directly into a store test. The `keel-reproduce` skill walks through that translation.

### The loop

These pieces add up to one working loop, which the skills follow for every kind of task:

1. **Observe** the behaviour in a real browser, reading `keel.actions()` and `keel.state()`.
2. **Reproduce** it as a store test, which fails for the reason observed.
3. **Change** the store side, in the one place the rules say it goes, until the test passes.
4. **Check** the rules with lint and types, and run the whole store suite.
5. **Verify** in the browser again, and report how strong the evidence is.

## The idea

If a piece of state would matter to anyone other than the component currently showing it, it lives in the Redux store. That covers form values, open dialogs, the current route, filters, server data and whether a page is ready to show. React components read the small pieces of that state they draw, render them, and send the user's intentions back as actions. They don't own workflow state, fetch data or decide what happens next.

The rest follows from that:

- **The URL is part of the store.** The router keeps the browser's history and a Redux slice in step, and navigation is an action.
- **What a route needs is declared, not coded.** Each route lists its requirements, such as "signed in" or "this note is in the list". The framework works out from the store whether the route is pending, ready, redirecting or failed, and the app renders from that one answer. If the data changes after the page shows, the answer changes with it.
- **A client copy of server data lives in the store.** It arrives through RTK Query, parsed by a schema, including snapshots pushed over WebSockets. The Worker's storage stays authoritative.
- **Components read the store directly.** A component that needs store data selects it itself, so data is never passed down through components that don't use it, and a change re-renders only what shows it.
- **Styling is CSS custom properties in cascade layers,** so a redesign never has to touch Redux.

## What is in this repository

| Path | What it is | Its guide and the skill that explains it |
| --- | --- | --- |
| `packages/router` | `@keel/router`: route definitions, typed navigation, query codecs, history, and leaving the app with a full document load. Route state is a Redux slice. | [README](packages/router/README.md) |
| `packages/form` | `@keel/form`: form state as a slice, per-field selectors, validation and submission in middleware. | [README](packages/form/README.md) |
| `packages/core` | `@keel/core`: the HTTP base query, the user-facing error gate, route resolution and `RouteView`. | `keel-endpoints`, `keel-errors`, `keel-requirements` |
| `packages/live` | `@keel/live`: the live wire format (`@keel/live/wire`), the publishing helpers for a Worker or Durable Object (`@keel/live/server`) and the client's `liveQuery` (`@keel/live/client`). The Notes example publishes a shared notebook from a Durable Object, removes a member's socket in order with delivery, and carries the newest public note event in each snapshot. | `keel-live` |
| `packages/ds` | `@keel/ds`: CSS-first UI for Keel apps. Native HTML styled by CSS, small React components for markup and props, and a few interactive widgets, each imported from its own subpath (`@keel/ds/button`, `@keel/ds/text-field`). It includes the `--ui-*` token contract, the cascade layer order and three named themes. | [README](packages/ds/README.md), [contributing](docs/ds/contributing.md), `keel-ds-use`, `keel-ds-contribute` |
| `packages/test` | `@keel/test`: the store test harness. | `keel-store-tests` |
| `packages/devtools` | `@keel/devtools`: the Redux recorder and the `keel` browser global. | `keel-reproduce` |
| `packages/lint` | `@keel/lint`: the `keel-lint` command. | `keel-maintain` |
| `apps/starter` | A copyable application root: `apps/web` has every root file of a Keel app with no modules, `apps/worker` is a Cloudflare Worker with the foundation every app needs (request ids, problem responses, a D1 database with an empty migration history, and a test harness), and `packages/contracts` holds the shared Zod shapes. New apps start as a copy of it. | [EXAMPLE](apps/starter/EXAMPLE.md), [README](apps/starter/README.md), `keel-start-app` |
| `apps/notes` | A complete example app in the same shape (`apps/web`, `apps/worker`, `packages/contracts`), with a command line besides (`apps/cli`). The web client uses every part of the framework and has a Vite development server. The Worker is the full stack: Hono and OpenAPI routes, D1 with Drizzle, Better Auth sessions, command receipts, notebooks and sharing, a Durable Object per notebook for live snapshots, a transactional outbox feeding a Queue for activity and live delivery, MCP over Streamable HTTP with personal access tokens, and R2 attachments. The command line signs in with a code approved in the browser. The code shapes the skills teach come from here, and its tests prove them. | [EXAMPLE](apps/notes/EXAMPLE.md), [README](apps/notes/README.md), [observed evidence](docs/evidence/) |
| `apps/ds-catalogue` | The catalogue that renders every `@keel/ds` control with examples, and the Service Desk pilot with its local SQLite fixture. It carries the design system's browser tests. | [EXAMPLE](apps/ds-catalogue/EXAMPLE.md), [README](apps/ds-catalogue/README.md), [design-system records](docs/ds/) |
| `recipes` | Small, self-checking examples of shapes the apps don't show: a timed server lifecycle, contracts for several transports, the live wire format and a storage-design comparison. | [EXAMPLE](recipes/EXAMPLE.md) |

The packages ship TypeScript source, and apps compile them with Vite and Vitest. The router and form also build to `dist/`.

## How an application fits together

One page load, in order:

1. `main.tsx` installs the devtools, creates the store with `createAppStore`, and renders `<App />`.
2. `createAppStore` combines the module reducers with the router and API, and adds the API, router and resolver middleware plus each module's. It passes the outside world (origin, `fetch`, live socket client) as the thunk `extra`, which is how tests replace it.
3. The router matches the URL and commits the route to the store.
4. The resolver's middleware sees the commit, starts the route's requirements (and its parents'), and holds their subscriptions while the route stays committed.
5. `App` renders `RouteView`, which shows a loading panel while the route is pending, a failure panel if a requirement failed, and the route's page when it is ready. A redirect is dispatched by the middleware.
6. From then on, every interaction is a dispatched action, and React re-renders only where a selected value changed.

The `keel` skill's `overview.md` walks through this in more detail, and its `structure.md` explains each file in an app.

## Using Keel in an application

An application owns its Keel code. There is no package to install from a registry and no submodule: the app holds a copy of each `@keel/*` package it uses, in `packages/keel-<name>`, and changes it if it needs to.

To start a new app, clone this repository and run the generator into a folder that is missing or empty and outside the clone:

```sh
node scripts/new-app.mjs ../booking --name booking                 # web client, Worker, contracts
node scripts/new-app.mjs ../booking --name booking --with-auth     # and sign-up, sign-in, sign-out
```

It copies `apps/starter` and the packages it needs from the clone's current commit, renames the workspaces to the app's namespace, writes `AGENTS.md` and `README.md` (each says which commit and date the app started from), installs, and makes the first commit. The generated `AGENTS.md` ends with a "What this app is" placeholder for the app's agent to fill in.

To add a capability to an app, find it in [EXAMPLES.md](EXAMPLES.md), read that one section and copy the files it names. The commit recorded in the app is there so you can later compare the app's copy with what has changed here, and port what you want.

The sign-in flow in a generated app, and in Notes, is the real one: `POST /api/session/sign-up` or `POST /api/session` sets a Better Auth session cookie, and `GET /api/session` returns the public user together with a CSRF token derived from that session. Every other unsafe request must carry the Worker's own origin in its `Origin` header (only sign-up and sign-in accept a request with none) and that token in `x-csrf-token`, and a write also carries an `idempotency-key` that a retry reuses. The browser holds the token as a cache of what the server said, not as a permission (the `keel-auth` skill).

## The skills

The skills are Keel's documentation for agents, and they are written to be read by people too. They aren't in this repository. They're hosted on [Skillfiles](https://skillfiles.dev), made by the author of Keel.

**[Download the Keel skills](https://app.skillfiles.dev/dashboard/public/5ee8e72d-2192-40ff-b3bd-89ea2b5e688e).** You need a Skillfiles account, and a free one will do. The zip holds one folder for each skill: `keel`, the `keel-*` skills, and the two MCP publishing skills they link to. Unzip it into your app's `.claude/skills` folder for Claude Code, or `.agents/skills` for Codex.

If your agent is already connected to your own Skillfiles library, you can press **Clone** on the same page instead, which copies the whole set into your global skills as private copies. There are about 40 of them, which is more than the 25 skills a free library holds, so cloning needs a paid plan.

Either way you get the skills as they are that day. To get later changes, download them again, or delete your clones and clone again.

`keel` holds the rules and routes a task to the skill that owns it; [EXAMPLES.md](EXAMPLES.md) names the skill that goes with each capability.

Skills point at the code instead of copying it. A `keel:` path such as `keel:packages/form/src/index.ts` is a file on this repository's `main` branch, so moving a file here can break a skill. `npm run check:skill-paths -- <folder holding the skills>` checks a copy of the skills against this checkout: frontmatter, links between skills, every `keel:` path and the rule numbers.

## Working on this repository

### Source layout

`packages/*` are the `@keel/*` libraries. `apps/starter` and `apps/notes` are application roots (`apps/web`, `apps/worker`, `packages/contracts`), and `apps/ds-catalogue` is the design-system catalogue. `recipes` holds the small examples. `scripts` holds the generator (`new-app.mjs`) and the checks. `docs/evidence` records what was observed running Notes, `docs/ds` records the design system, and [`docs/release`](docs/release/full-stack-kit.md) records what has and hasn't been demonstrated.

### Commands

```sh
npm install
npm run check          # lint, typecheck, layer, state-machine, recipe and foundation checks, tests (including the design system's browser tests) and build
npm run test:engines   # the Service Desk workflow and state-conflict audit in Chromium, Firefox and WebKit (CI runs it after check)
npm run check:skill-paths -- <folder>   # a copy of the library's Keel skills against this checkout
npm run dev -w @keel-notes/worker    # the Notes Worker with a local D1 database, at http://127.0.0.1:8787
npm run dev -w @keel-notes/web       # the Notes web client at http://127.0.0.1:5173, forwarding /api to the Worker
npm run dev -w @keel/ds-catalogue    # the design-system catalogue, and the Service Desk pilot at /pilot/
```

Browsers come from `npx playwright install chromium firefox webkit`. `npm run check` runs the catalogue's tests in Chromium; the catalogue's Playwright web server listens on `127.0.0.1:5186` unless `KEEL_PLAYWRIGHT_PORT` says otherwise. CI also generates two apps, with and without sign-in, and runs each one's own checks.

### Running Notes locally

The Notes web client talks to the real Notes Worker. Start the Worker first, then the client, and open http://127.0.0.1:5173. Create an account on the sign-up page, or run `npm run seed -w @keel-notes/worker` once (with the Worker running) and sign in as `ada@example.com` with the password `keel-demo-1`. Vite forwards `/api` to the Worker, whose port is `NOTES_WORKER_PORT` (default 8787), and the Worker must list the Vite origin in `TRUSTED_ORIGINS`, which its generated `.dev.vars` does. To check the real single-origin setup, run `npm run build -w @keel-notes/web` and then the Worker alone: `wrangler dev` serves the built client and the API from http://127.0.0.1:8787. The [Notes README](apps/notes/README.md) has the details.

Port 8787 is only the convenient default of `npm run dev`. For evidence, never assume an origin. Start Wrangler on a free port with a private state directory, `wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to <fresh directory>`, and read the origin from its `Ready on` line. Give each run its own `WRANGLER_REGISTRY_PATH` so two runs don't find each other, and stop a Worker by its process id, because other projects on the machine run Wrangler too (the `keel-verify` skill).

The design system's browser tests need the Playwright engines installed as above. `apps/notes` and `apps/starter` are each an application root with its own `package.json`, but they are not npm workspaces themselves. The framework's root `package.json` lists their `apps/web`, `apps/worker` and `packages/contracts` folders explicitly, so one root `package-lock.json` covers everything. A generated app is its own npm project with its own lockfile; see the starter's README.

Agent instructions for this repository are in [`.agents/AGENTS.md`](.agents/AGENTS.md); `AGENTS.md` and `CLAUDE.md` at the root link to it.
