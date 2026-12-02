# Keel

Keel is a framework for building single-page React applications in which the Redux store holds everything the application knows, and React only draws it. It is built for AI agents to work in as much as for people: an agent can find where anything lives, change it in the one right place, and prove the change works, without guessing.

This README is the reference for the whole framework. It explains the ideas and how the parts fit together, and links to the [skills](.agents/skills/) for the detail. The skills are the single source of truth for the rules and procedures. Where this README and a skill differ, the skill is right, and this README should be fixed.

## Contents

1. [Why the name](#why-the-name)
2. [Why Keel is built for agents](#why-keel-is-built-for-agents)
3. [The idea](#the-idea)
4. [What is in this repository](#what-is-in-this-repository)
5. [How an application fits together](#how-an-application-fits-together)
6. [Using Keel in an application](#using-keel-in-an-application)
7. [The skills](#the-skills)
8. [Working on Keel itself](#working-on-keel-itself)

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

An agent follows these paths instead of searching ([`keel` skill, "Find your way around"](.agents/skills/keel/SKILL.md#find-your-way-around)). Because the answer is always the same, the agent also knows where its own change goes before it writes a line.

### Strict rules keep every part the same shape

Keel has twenty-seven numbered rules, K-01 to K-27, in [the root skill](.agents/skills/keel/SKILL.md#the-rules). K-01 to K-15 govern the client. K-16 to K-27 govern the rest of the stack: one outcome across the layers, shared contracts, one owner for each invariant, storage, authentication and revocation, replayable commands, events, HTTP and MCP surfaces, backend state machines and verification in a running environment. They are strict on purpose. Strictness is what makes an agent's code look like the code already there, and what makes a review a matter of checking rules instead of weighing taste.

The rules that can be checked by a machine are: `@keel/lint` fails the build when a module imports another's private files, when modules import each other in a cycle, when a thunk or listener sits outside a module, when a file is misnamed, when a design value is set inline, when an internal error code appears in the UI, or when code navigates through `window.location` (leaving the app for another document goes through `router.leave`). TypeScript enforces more: every route has a page, navigation arguments match the route, and server responses are parsed by a schema rather than cast. What is left for review cites rule numbers, so a finding is "breaks K-02 at `note-list.tsx:14`", not an opinion.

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

The [store tests skill](.agents/skills/keel-store-tests/SKILL.md) is the full guide, and `apps/notes` has a store test for every part of the framework.

### Real browser sessions can be read as data

Some bugs only show up in a real browser, in a real sequence of clicks. In a development build, Keel puts the store's history on `window`, so an agent driving a browser can read it directly:

```js
keel.actions()   // every action the store has seen, oldest first
keel.capture()   // JSON Lines: each action with its payload, then the current state
keel.state()     // the store's current state
```

After signing in and opening a note in the example app, `keel.actions()` reads as the story of the session: the signed-out session check is rejected and the router redirects to sign in; the sign-in form's fields change and validate; the sign-in request succeeds; the API cache is reset; the route's requirements start again; the live notes arrive; and the router commits the note's page. An agent doesn't have to infer what happened from the screen. It reads it.

The same recorder is on keyboard shortcuts for people (Alt+Shift+R to record, Alt+Shift+C to copy), and it redacts values that look like secrets, including secret parameters in URLs such as a reset link's `?token=`. A capture records the route, the actions in order and the state at each point, so it translates directly into a store test. The [reproduce skill](.agents/skills/keel-reproduce/SKILL.md) walks through that translation.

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

| Path | What it is | Its guide |
| --- | --- | --- |
| `packages/router` | `@keel/router`: route definitions, typed navigation, query codecs, history, and leaving the app with a full document load. Route state is a Redux slice. | [README](packages/router/README.md) |
| `packages/form` | `@keel/form`: form state as a slice, per-field selectors, validation and submission in middleware. | [README](packages/form/README.md) |
| `packages/core` | `@keel/core`: the HTTP base query, the user-facing error gate, route resolution and `RouteView`. | [keel-endpoints](.agents/skills/keel-endpoints/SKILL.md), [keel-errors](.agents/skills/keel-errors/SKILL.md), [keel-requirements](.agents/skills/keel-requirements/SKILL.md) |
| `packages/live` | `@keel/live`: the live wire format (`@keel/live/wire`), the publishing helpers for a Worker or Durable Object (`@keel/live/server`) and the client's `liveQuery` (`@keel/live/client`). The Notes example publishes a shared notebook from a Durable Object, removes a member's socket in order with delivery, and carries the newest public note event in each snapshot. | [keel-live](.agents/skills/keel-live/SKILL.md) |
| `packages/ds` | `@keel/ds`: CSS-first UI for Keel apps. Native HTML styled by CSS, small React components for markup and props, and a few interactive widgets, each imported from its own subpath (`@keel/ds/button`, `@keel/ds/text-field`). It includes the `--ui-*` token contract, the cascade layer order and three named themes. | [README](packages/ds/README.md), [contributing](docs/ds/contributing.md), [keel-ds-use](.agents/skills/keel-ds-use/SKILL.md), [keel-ds-contribute](.agents/skills/keel-ds-contribute/SKILL.md) |
| `packages/test` | `@keel/test`: the store test harness. | [keel-store-tests](.agents/skills/keel-store-tests/SKILL.md) |
| `packages/devtools` | `@keel/devtools`: the Redux recorder and the `keel` browser global. | [keel-reproduce](.agents/skills/keel-reproduce/SKILL.md) |
| `packages/lint` | `@keel/lint`: the `keel-lint` command. | [keel-maintain](.agents/skills/keel-maintain/SKILL.md) |
| `apps/starter` | A copyable application root: `apps/web` has every root file of a Keel app with no modules, `apps/worker` is a Cloudflare Worker with the foundation every app needs (request ids, problem responses, a D1 database with an empty migration history, and a test harness), and `packages/contracts` holds the shared Zod shapes. New apps start as a copy of it. | [keel-start-app](.agents/skills/keel-start-app/SKILL.md), [README](apps/starter/README.md) |
| `apps/notes` | A complete example app in the same shape (`apps/web`, `apps/worker`, `packages/contracts`). The web client uses every part of the framework and has a Vite development server. The Worker is the full stack: Hono and OpenAPI routes, D1 with Drizzle, Better Auth sessions, command receipts, notebooks and sharing, a Durable Object per notebook for live snapshots, a transactional outbox feeding a Queue for activity and live delivery, MCP over Streamable HTTP with personal access tokens, and R2 attachments. Every code shape the skills teach comes from here, and its tests prove them. | [README](apps/notes/README.md), [observed evidence](docs/evidence/) |
| `apps/ds-catalogue` | The catalogue that renders every `@keel/ds` control with examples, and the Service Desk pilot with its local SQLite fixture. It carries the design system's browser tests. | [README](apps/ds-catalogue/README.md), [design-system records](docs/ds/) |
| `.agents/skills` | The Keel skills. | [The skills](#the-skills) |

The packages ship TypeScript source, and apps compile them with Vite and Vitest. The router and form also build to `dist/`.

## How an application fits together

One page load, in order:

1. `main.tsx` installs the devtools, creates the store with `createAppStore`, and renders `<App />`.
2. `createAppStore` combines the module reducers with the router and API, and adds the API, router and resolver middleware plus each module's. It passes the outside world (origin, `fetch`, live socket client) as the thunk `extra`, which is how tests replace it.
3. The router matches the URL and commits the route to the store.
4. The resolver's middleware sees the commit, starts the route's requirements (and its parents'), and holds their subscriptions while the route stays committed.
5. `App` renders `RouteView`, which shows a loading panel while the route is pending, a failure panel if a requirement failed, and the route's page when it is ready. A redirect is dispatched by the middleware.
6. From then on, every interaction is a dispatched action, and React re-renders only where a selected value changed.

The [`keel` skill's overview](.agents/skills/keel/overview.md) walks through this in more detail, and [`structure.md`](.agents/skills/keel/structure.md) explains each file in an app.

## Using Keel in an application

An application adds this repository as a git submodule at `keel/`, pinned to one commit, and lists `keel/packages/*` in its npm workspaces. The submodule's commit is the app's Keel version. Upgrading Keel means moving the submodule to a newer commit and following that commit's skills, which sit in the same checkout at `keel/.agents/skills/`.

To start a new app, run the generator from a checkout of this repository, into a directory that is missing or empty and outside the checkout:

```sh
node scripts/new-app.mjs ../booking --name booking                 # web client, Worker, contracts
node scripts/new-app.mjs ../booking --name booking --with-auth     # and sign-up, sign-in, sign-out
```

It runs `git init`, adds this repository as the pinned `keel/` submodule (`--keel-commit`, default this checkout's `HEAD`, which must be reachable from `--keel-url`, default this checkout's `origin`), copies that commit's `apps/starter`, renames the workspaces to the app's namespace, links the app's `AGENTS.md` and `.agents/skills` to Keel's skills, installs dependencies and commits nothing. `--with-auth` also copies the `session` module from Notes in all three runtimes, with its first D1 migration. The generated `AGENTS.md` ends with a "What this app is" placeholder for the app's agent to fill in. The [keel-start-app skill](.agents/skills/keel-start-app/SKILL.md) has the whole procedure, including the first gates to run.

The sign-in flow in a generated app, and in Notes, is the real one: `POST /api/session/sign-up` or `POST /api/session` sets a Better Auth session cookie, and `GET /api/session` returns the public user together with a CSRF token derived from that session. Every other unsafe request must carry the Worker's own origin in its `Origin` header (only sign-up and sign-in accept a request with none) and that token in `x-csrf-token`, and a write also carries an `idempotency-key` that a retry reuses. The browser holds the token as a cache of what the server said, not as a permission ([keel-auth](.agents/skills/keel-auth/SKILL.md)).

## The skills

The skills are Keel's documentation for agents, and they are written to be read by people too. There are 36, arranged in four layers, and each layer loads skills from the one below:

| Layer | Skills | What they hold |
| --- | --- | --- |
| Root | [`keel`](.agents/skills/keel/SKILL.md) | The rules (K-01 to K-27), how to find your way around an app and its Worker, how to read framework files at the right commit, and which skill fits a task. Every other skill loads it first. |
| Goals | [`keel-start-app`](.agents/skills/keel-start-app/SKILL.md), [`keel-build-feature`](.agents/skills/keel-build-feature/SKILL.md), [`keel-fix-bug`](.agents/skills/keel-fix-bug/SKILL.md), [`keel-change-presentation`](.agents/skills/keel-change-presentation/SKILL.md), [`keel-add-tests`](.agents/skills/keel-add-tests/SKILL.md), [`keel-refactor`](.agents/skills/keel-refactor/SKILL.md), [`keel-fix-performance`](.agents/skills/keel-fix-performance/SKILL.md), [`keel-review`](.agents/skills/keel-review/SKILL.md), [`keel-maintain`](.agents/skills/keel-maintain/SKILL.md), [`keel-propose-convention`](.agents/skills/keel-propose-convention/SKILL.md), [`keel-framework-change`](.agents/skills/keel-framework-change/SKILL.md) | One per kind of work. A short sequence of steps, each loading a stage or capability skill. These are what an agent finds when it starts a task. |
| Stages | [`keel-plan-slice`](.agents/skills/keel-plan-slice/SKILL.md), [`keel-store-tests`](.agents/skills/keel-store-tests/SKILL.md), [`keel-reproduce`](.agents/skills/keel-reproduce/SKILL.md), [`keel-verify`](.agents/skills/keel-verify/SKILL.md) | Procedures several goals share, written once so they mean the same thing everywhere. |
| Capabilities | Client: [`keel-state`](.agents/skills/keel-state/SKILL.md), [`keel-routing`](.agents/skills/keel-routing/SKILL.md), [`keel-requirements`](.agents/skills/keel-requirements/SKILL.md), [`keel-forms`](.agents/skills/keel-forms/SKILL.md), [`keel-components`](.agents/skills/keel-components/SKILL.md), [`keel-styling`](.agents/skills/keel-styling/SKILL.md), [`keel-tables`](.agents/skills/keel-tables/SKILL.md). Between client and Worker: [`keel-contracts`](.agents/skills/keel-contracts/SKILL.md), [`keel-endpoints`](.agents/skills/keel-endpoints/SKILL.md), [`keel-errors`](.agents/skills/keel-errors/SKILL.md), [`keel-live`](.agents/skills/keel-live/SKILL.md), [`keel-mcp`](.agents/skills/keel-mcp/SKILL.md). Worker: [`keel-modules`](.agents/skills/keel-modules/SKILL.md), [`keel-storage`](.agents/skills/keel-storage/SKILL.md), [`keel-auth`](.agents/skills/keel-auth/SKILL.md), [`keel-events`](.agents/skills/keel-events/SKILL.md), [`keel-backend-state`](.agents/skills/keel-backend-state/SKILL.md). Design system: [`keel-ds-use`](.agents/skills/keel-ds-use/SKILL.md), [`keel-ds-contribute`](.agents/skills/keel-ds-contribute/SKILL.md), [`keel-ds-state-machines`](.agents/skills/keel-ds-state-machines/SKILL.md). | One per part of the framework: the rules that apply, a procedure per task, code shapes, how to test it and a review checklist. |

**Each skill reads only what it needs.** A skill's `SKILL.md` holds what every use of it needs, and its other files hold what only some tasks need. Adding a route reads `keel-routing/routes.md` and never loads `navigation.md`. The rules live once, in the root skill, and every other skill cites them by number.

**Skills point at the code, not copies of it.** Where a skill needs an exact API or a complete example, it points at the file with a `keel:` path, such as `keel:packages/form/src/index.ts` or `keel:apps/notes/apps/web/src/store.ts`. A `keel:` path is a file in this repository at one exact commit, which the root skill's `keel-commit` records. In this repository that is `local`: the skills and the code are in the same commit, so they always match. When the skills are published to a skill library, the publish step records the commit they came from, and an agent reads `keel:` files at that commit and no other. Either way, the instructions an agent follows describe exactly the code it is running.

**The skills are checked like code.** `npm run check:skills` validates every skill's frontmatter, every reference between skills, every `keel:` path and every rule number a skill cites, and confirms that every skill is reachable from the root. `npm run check:examples` runs the executable examples inside skills (the timed-hold lifecycle in `keel-backend-state`, the notes contract in `keel-contracts` and the decision evaluator in `keel-plan-slice`), so a code shape a skill teaches can't quietly stop working.

The skills are in `.agents/skills`, and `.claude/skills` links to them, so Claude Code, Codex and Cursor all find the same set.

## Working on Keel itself

### Source layout

`packages/*` are the `@keel/*` libraries. `apps/starter` and `apps/notes` are application roots (`apps/web`, `apps/worker`, `packages/contracts`), and `apps/ds-catalogue` is the design-system catalogue. `.agents/skills` holds the skills. `scripts` holds the generator (`new-app.mjs`), the checks (`check-skills.mjs`, `check-examples.mjs`, `check-layers.mjs`, `check-state-machines.mjs`, `foundation.mjs`) and the publisher (`publish-skills.mjs`). `docs/evidence` records what was observed running Notes, `docs/ds` records the design system, and [`docs/release`](docs/release/full-stack-kit.md) records what a release has and hasn't demonstrated.

### Commands

```sh
npm install
npm run check          # lint, typecheck, layer and state-machine checks, skills' executable examples, tests (including the design system's browser tests), build every package and app, and check the skills
npm run test:engines   # the Service Desk workflow and state-conflict audit in Chromium, Firefox and WebKit (CI runs it after check)
npm run publish:skills # from a clean, committed tree: dist/skills with keel-commit set to HEAD
npm run dev -w @keel-notes/worker    # the Notes Worker with a local D1 database, at http://127.0.0.1:8787
npm run dev -w @keel-notes/web       # the Notes web client at http://127.0.0.1:5173, forwarding /api to the Worker
npm run dev -w @keel/ds-catalogue    # the design-system catalogue, and the Service Desk pilot at /pilot/
```

### Release checks

A release is `npm ci` and `npm run check` from a clean checkout (Node 22, as in CI), `npm run test:engines`, then two apps generated outside the checkout (with and without `--with-auth`) that each pass their own `npm run check`, and finally `npm run publish:skills`, which stamps the Keel commit into the root skill. Browsers come from `npx playwright install chromium firefox webkit`. `npm run check` runs the catalogue's tests in Chromium; the catalogue's Playwright web server listens on `127.0.0.1:5186` unless `KEEL_PLAYWRIGHT_PORT` says otherwise. [`docs/release/full-stack-kit.md`](docs/release/full-stack-kit.md) is the record for the full-stack kit: the inputs and their checksums, the tested versions, which acceptance journeys were observed, and what wasn't.

### Running Notes locally

The Notes web client talks to the real Notes Worker. Start the Worker first, then the client, and open http://127.0.0.1:5173. Create an account on the sign-up page, or run `npm run seed -w @keel-notes/worker` once (with the Worker running) and sign in as `ada@example.com` with the password `keel-demo-1`. Vite forwards `/api` to the Worker, whose port is `NOTES_WORKER_PORT` (default 8787), and the Worker must list the Vite origin in `TRUSTED_ORIGINS`, which its generated `.dev.vars` does. To check the real single-origin setup, run `npm run build -w @keel-notes/web` and then the Worker alone: `wrangler dev` serves the built client and the API from http://127.0.0.1:8787. The [Notes README](apps/notes/README.md) has the details.

Port 8787 is only the convenient default of `npm run dev`. For evidence, never assume an origin. Start Wrangler on a free port with a private state directory, `wrangler dev --local --ip 127.0.0.1 --port 0 --inspector-port 0 --persist-to <fresh directory>`, and read the origin from its `Ready on` line. Give each run its own `WRANGLER_REGISTRY_PATH` so two runs don't find each other, and stop a Worker by its process id, because other projects on the machine run Wrangler too ([keel-verify](.agents/skills/keel-verify/local-session.md)).

The design system's browser tests need the Playwright engines installed as above. `apps/notes` and `apps/starter` are each an application root with its own `package.json`, but they are not npm workspaces themselves. The framework's root `package.json` lists their `apps/web`, `apps/worker` and `packages/contracts` folders explicitly, so one root `package-lock.json` covers everything. A copied app runs `npm install` and gets its own lockfile; see the app's README.

Agent instructions for this repository are in [`.agents/AGENTS.md`](.agents/AGENTS.md); `AGENTS.md` and `CLAUDE.md` at the root link to it. Changing a package means updating the skills that describe it in the same change ([keel-framework-change](.agents/skills/keel-framework-change/SKILL.md)).
