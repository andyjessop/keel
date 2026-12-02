---
name: keel-framework-change
description: "Read this when the work changes Keel itself in the framework repository, including a shared package (core, devtools, ds, form, lint, live, router, test), a protocol, the starter, the Notes reference app or the skills distributed to other applications. It explains which implementation, examples, contract checks and instructions must move together so that an application following a published skill gets code from the same Keel revision, and which skills describe which package. Use it when maintaining or preparing a release of the framework. For dependency or configuration work in a generated app, use keel-maintain."
---

# Change the framework

Read `../keel/SKILL.md` for the application's pinned conventions.

## When to use this skill

Use it when the change is to the Keel repository: a `@keel/*` package, `apps/starter`, `apps/notes`, `apps/ds-catalogue`, or the skills in `.agents/skills`. `apps/starter` and `apps/notes` are application roots, not workspaces: each holds `apps/web`, `apps/worker` and `packages/contracts` (named `@keel-starter/*` and `@keel-notes/*`), and the root `package.json` lists those folders explicitly. Install and run scripts from the repository root, with `-w <workspace name>`. The skills are Keel's documentation and live in the same repository, so a framework change isn't finished until the skills that describe the changed behaviour are updated in the same commit.

## Steps

1. Work in the Keel repository. Record the branch and commit you are changing. Identify the promise, owning rule, public exports, affected packages and the starter or Notes journey that demonstrates the change. For a contribution that came out of an application, use `../keel-propose-convention/SKILL.md` first. Read the package's own README and tests.
2. Change the implementation with the smallest reference slice or fixture demonstrating it. Evolve packages, starter and Notes in step where the capability crosses them. Demonstrate the capability through its normal application entry, and exercise the declared wire and stored shapes with valid and invalid examples. `apps/notes` is where every code shape in the skills comes from, so a new or changed shape is written and tested there first, and `apps/starter` holds the root files every app starts with. A change to `@keel/ds` is also shown in `apps/ds-catalogue` (an example and its browser test) and follows `../keel-ds-contribute/SKILL.md`. Test each package in its own suite. `@keel/router` keeps full line, branch and function coverage.
3. Update the skills that describe the changed code, owning rules, package documents and discovery links in the same revision. Find them in the table below, then change every procedure, code shape and checklist item that the change affects. Each skill's reference files are listed in its `SKILL.md`, so check those too. Ensure the starter builds without importing product code from Notes. The TypeScript and JSON specimens inside skills (`keel-backend-state/examples`, `keel-contracts/examples`, `keel-live/protocol`, `keel-plan-slice/evaluator`) are documentation that runs on its own outside the repository, so `biome.json` leaves `.agents/skills` (and the imported audit probes in `docs/audits`) out of formatting and linting. Edit them by hand in the style they are written in. The three that have checks (`keel-backend-state/examples`, `keel-contracts/examples`, `keel-plan-slice/evaluator`) run from the root with `npm run check:examples`, which `npm run check` includes, using the root install. When you add an example with a check, add it to the list in `scripts/check-examples.mjs`, because nothing discovers it for you, and name its folder as `` `examples/` `` in its skill's `SKILL.md` so `check:skills` accepts it.
4. If a rule changes, update its text in `../keel/SKILL.md` and keep its number. Give a new rule the next unused number, and never reuse a removed one. If the change is breaking, raise `keel-version` in `../keel/SKILL.md`. Adjust the boundary lint (`@keel/lint`) and `scripts/check-skills.mjs` for new locations and examples.
5. Run `npm run check` at the repository root. It runs every package's and app's lint, typecheck, tests and build, the design-system layer and state-machine checks, the skills' executable examples (`check:examples`), and `check:skills`, which also runs the starter/Notes foundation drift check (`scripts/foundation.mjs`) and validates every skill's frontmatter, every reference between skills, every `keel:` path and every rule number a skill cites. Follow `../keel-maintain/upstream.md` for platform pins.
6. Verify with `../keel-verify/SKILL.md`, running the Notes web client against the real Notes Worker (`npm run dev -w @keel-notes/worker`, then `npm run dev -w @keel-notes/web`, and sign up on the sign-up page) in a browser when the change is visible there. Record what was observed in `docs/evidence/` when it is a capability the skills teach. When the change touches the starter or the session module, commit it and generate two apps outside the checkout, with and without `--with-auth` (`node scripts/new-app.mjs <empty directory> --name <app> --keel-url <this checkout> --keel-commit <the commit>`; nothing needs to be pushed when `--keel-url` is the local path), run `npm run check` in each, and delete them afterwards.
7. Publish only supported capabilities, from a committed, clean tree: `npm run publish:skills` writes a copy of the skills to `dist/skills/` with `keel-commit` set to the current commit, ready to upload. Never edit `keel-commit` by hand. A skill whose reference is incomplete stays out of the release until its gate is met.

## Which skills describe which package

| Package or app | Skills to check |
| --- | --- |
| `@keel/router` | `../keel-routing/SKILL.md`, `../keel-routing/routes.md`, `../keel-routing/navigation.md`, `../keel-requirements/concepts.md` |
| `@keel/form` | `../keel-forms/SKILL.md` and its reference files |
| `@keel/core/http` | `../keel-endpoints/SKILL.md`, `../keel-endpoints/mutations.md`, `../keel-endpoints/queries.md` |
| `@keel/core/errors` | `../keel-errors/SKILL.md`, `../keel-errors/problem-details.md` |
| `@keel/core/resolve` and `@keel/core/react` | `../keel-requirements/SKILL.md` and its reference files, `../keel-start-app/SKILL.md` and `apps/starter` |
| `@keel/live/wire` and `@keel/live/server` | `../keel-live/SKILL.md`, `../keel-live/connection.md`, `../keel-live/protocol/wire.ts` (the standalone copy of the schemas), `../keel-contracts/SKILL.md`, `../keel-auth/access-by-surface.md` |
| `@keel/live/client` | `../keel-live/SKILL.md`, `../keel-store-tests/server-responses.md` |
| `@keel/test` | `../keel-store-tests/SKILL.md`, `../keel-start-app/SKILL.md` and `apps/starter` |
| `@keel/devtools` | `../keel-reproduce/recorder.md`, `../keel-store-tests/SKILL.md` |
| `@keel/lint` | `../keel-maintain/SKILL.md`, `../keel-modules/boundaries.md`, and the skill that owns the changed rule |
| `@keel/ds` | `../keel-ds-use/SKILL.md`, `../keel-ds-contribute/SKILL.md`, `../keel-ds-state-machines/SKILL.md`, `../keel-styling/SKILL.md`, `../keel-tables/SKILL.md`, `../keel-components/placement.md` |
| The web workspace of `apps/notes` and `apps/starter` | `../keel-state/SKILL.md`, `../keel-components/SKILL.md`, `../keel-requirements/SKILL.md`, `../keel-routing/SKILL.md`, `../keel-forms/SKILL.md`, `../keel-endpoints/mutations.md`, `../keel-modules/store-wiring.md`, `../keel-modules/layout.md`, `../keel/structure.md` |
| The files `apps/notes` and `apps/starter` share (listed in `scripts/foundation.mjs`: the problem contract, `problem.ts`, `database.ts`, `input-hash.ts`, the Worker's test harness `browser.ts`, the dev-vars script, the Drizzle and Vitest configs, the root Biome and TypeScript settings) | Change both copies together: `check:skills` fails when they differ. Then `../keel-start-app/SKILL.md`, `../keel-errors/problem-details.md` and `../keel-modules/worker-wiring.md`. |
| The session module (`modules/session` in the contracts, Worker and web of `apps/notes`), which `scripts/new-app.mjs --with-auth` copies into a generated app | `../keel-auth/SKILL.md`, `../keel-start-app/SKILL.md`. Add any new file in that module to `AUTH_FILES` in `scripts/new-app.mjs`, keep its edits and the templates in `scripts/with-auth` in step with Notes' code, and generate an app with `--with-auth` to check that it still lints, typechecks and passes its tests. |
| The Worker and contracts of `apps/notes` and `apps/starter` | `../keel-contracts/SKILL.md`, `../keel-contracts/contract-layout.md`, `../keel-endpoints/worker-http.md`, `../keel-errors/problem-details.md`, `../keel-storage/SKILL.md`, `../keel-storage/atomic-writes.md`, `../keel-auth/SKILL.md`, `../keel-modules/layout-and-domain.md`, `../keel-modules/worker-wiring.md`, `../keel/structure.md` |
| Notes events: the outbox, queue, consumers and activity | `../keel-events/SKILL.md`, `../keel-events/delivery.md` |
| Notes live notebooks: the Durable Object and snapshots | `../keel-live/SKILL.md`, `../keel-live/connection.md`, `../keel-auth/SKILL.md` |
| Notes MCP and access tokens | `../keel-mcp/SKILL.md`, `../keel-mcp/tool-results.md`, `../keel-auth/SKILL.md` |
| Notes attachments and R2 | `../keel-storage/SKILL.md`, `../keel-storage/atomic-writes.md`, `../keel-ds-use/SKILL.md` |
| A backend lifecycle (XState) | `../keel-backend-state/SKILL.md`, `../keel-backend-state/transition-table.md` and `../keel-backend-state/when-to-model.md`. Their maintained example is `keel-backend-state/examples` (a timed hold: machine, table, guarded SQL), run by `npm run check:examples`. Notes has no timed lifecycle, so change the example, its README and these three files together. |
| Worker test helpers (`apps/notes/apps/worker/src/testing/`) | `../keel-add-tests/worker-tests.md`, `../keel-verify/local-session.md` |
| How the repository is checked and released | `../keel-maintain/SKILL.md`, `../keel-maintain/upstream.md`, `../keel-verify/SKILL.md`, this skill |
| Any public export | `../keel/packages.md` |

## Write a description an agent can choose from

The agent deciding whether to open a skill may have only its name, its description and the user's request. Write for that decision. Use the following procedure when adding a skill or changing what it does.

1. **Find the reason to open it.** Read the skill and the part of the parent workflow that calls it. Write down what the agent knows when it arrives, the decision or task these instructions help it complete, and what it should have when it leaves. Check that the body actually delivers that result. For the root skill, identify what the other skills already assume the agent knows.
2. **Choose two requests that separate it from its nearest neighbour.** Write one in a developer's words that calls for this skill. Change one fact so a different skill becomes the right next choice. Record both expected choices before drafting. For a capability used inside a larger workflow, make clear whether the request is to deliver the whole feature or to solve that particular part.
3. **Write the description from those answers.** Put the recognisable situation and the Keel scope in the opening sentence. Explain the decision the reader will be able to make or the outcome they can produce. Include a concrete example when the distinction would otherwise be hard to see. Mention a neighbouring skill when the user's wording could reasonably select either one. Keep going while a sentence adds information the agent needs to choose.
4. **Try the descriptions without the bodies.** Give another reader the requests and the catalogue of names and descriptions. Ask which skill they would open first, which one they would use next if the root is a prerequisite, and which words made that choice clear. Include an unrelated project using the same technology. For the root skill also ask why it is needed before a specialist, how it applies when the task starts inside the Worker workspace and when the root alone answers the question.
5. **Correct the precise ambiguity and repeat.** If the reader needs the body to choose, selects the wrong neighbour or cannot say what reading the skill gives them, find the missing condition and rewrite that part. If the body disagrees with the description, correct the claim or explicitly revisit the skill's scope. Rerun the affected pair, parse the frontmatter and check the limit of 1024 characters (`check:skills` enforces it) before release.

Use [`selection-examples.md`](selection-examples.md) for a set of requests with a separate answer key. When changing one description, start with the requests for it and its nearest neighbour.

For example, consider the request "Two people can claim the last seat." If the team has yet to decide what confirmation promises or who owns the claim, read `keel-plan-slice`. If that decision is agreed and the task is to write a transaction that permits one winner, read `keel-storage`. The words "last seat" are identical in both requests. Knowing what has already been decided tells the agent which instructions it needs.

## Skillfiles release hand-off

Build distribution files recursively at the release SHA. For each skill, send its complete file set through the authorised Skillfiles write path; omitting an existing file removes it from the new version. Include a human-readable reason and use the read version as expected_version when updating. Record the individual skill versions in one release manifest. Check that the root and all linked capabilities correspond to that release before advertising it. Release the routing entry after the dependencies are ready. If a nested file is unavailable from the registry, read it from the same verified Keel commit.

## Done

Done when `npm run check` passes, the example app shows the change working, and every skill in the table's rows for what you changed agrees with the new behaviour.
