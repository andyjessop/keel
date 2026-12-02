---
name: keel-framework-change
description: Changes the Keel framework itself, in the Keel repository - one of its packages (@keel/router, form, core, live, test, devtools, lint or ds), its starter or example app, or its skills - together with tests, the example app and every skill that describes the change. Use only when working in the Keel repository, not in an application built on it.
---

# Change the framework

## When to use this skill

Use it when the change is to the Keel repository: a `@keel/*` package, `apps/starter`, `apps/notes`, `apps/ds-catalogue`, or the skills in `.agents/skills`. `apps/starter` and `apps/notes` are application roots, not workspaces: each holds `apps/web`, `apps/worker` and `packages/contracts` (named `@keel-starter/*` and `@keel-notes/*`), and the root `package.json` lists those folders explicitly. Install and run scripts from the repository root, with `-w <workspace name>`. The skills are Keel's documentation and live in the same repository, so a framework change isn't finished until the skills that describe the changed behaviour are updated in the same commit.

## Steps

1. **Load `../keel/SKILL.md`**, then read the package's own README and tests.
2. **Change the package**, with tests in its own suite. `@keel/router` keeps full line, branch and function coverage.
3. **Change the example app** when the change affects how apps use Keel. A change to `@keel/ds` is also shown in `apps/ds-catalogue` (an example and its browser test) and follows `../keel-ds-contribute/SKILL.md`. `apps/notes` is where every code shape in the skills comes from, so a new or changed shape is written and tested there first, and `apps/starter` holds the root files every app starts with.
4. **Update the skills that describe the package.** Find them in this table, then change every procedure, code shape and checklist item that the change affects:

| Package | Skills to check |
| --- | --- |
| `@keel/router` | `../keel-routing/SKILL.md`, `../keel-requirements/concepts.md` |
| `@keel/form` | `../keel-forms/SKILL.md` |
| `@keel/core/http` | `../keel-endpoints/SKILL.md` |
| `@keel/core/errors` | `../keel-errors/SKILL.md` |
| The Worker and contracts of `apps/notes` and `apps/starter` | `../keel-contracts/SKILL.md`, `../keel-contracts/contract-layout.md`, `../keel-endpoints/worker-http.md`, `../keel-errors/problem-details.md`, `../keel-storage/SKILL.md`, `../keel-auth/SKILL.md`, `../keel-modules/layout-and-domain.md`, `../keel-modules/worker-wiring.md`, `../keel-events/SKILL.md`, `../keel-events/delivery.md`, `../keel-mcp/SKILL.md` and `../keel-mcp/tool-results.md` |
| `@keel/core/resolve` | `../keel-requirements/SKILL.md`, `../keel-start-app/SKILL.md` and `apps/starter` |
| `@keel/live` | `../keel-live/SKILL.md`, `../keel-store-tests/server-responses.md` |
| `@keel/test` | `../keel-store-tests/SKILL.md`, `../keel-start-app/SKILL.md` and `apps/starter` |
| `@keel/devtools` | `../keel-reproduce/recorder.md`, `../keel-store-tests/SKILL.md` |
| `@keel/lint` | `../keel-maintain/SKILL.md`, and the skill that owns the changed rule |
| `@keel/ds` | `../keel-ds-use/SKILL.md`, `../keel-ds-contribute/SKILL.md`, `../keel-ds-state-machines/SKILL.md`, `../keel-styling/SKILL.md`, `../keel-tables/SKILL.md`, `../keel-components/placement.md` |
| Any public export | `../keel/packages.md` |

Each skill's reference files are listed in its `SKILL.md`, so check those too.

   If a rule changes, update its text in `../keel/SKILL.md` and keep its number. Give a new rule the next unused number, and never reuse a removed one. If the change is breaking, raise `keel-version` in `../keel/SKILL.md`.
5. **Run `npm run check`** at the repository root. It runs every package's and app's lint, typecheck, tests and build, the design-system layer and state-machine checks, and `check:skills`, which validates every skill's frontmatter, every reference between skills, and every `keel:` path.
6. **Verify** with `../keel-verify/SKILL.md`, running the Notes web client against the real Notes Worker (`npm run dev -w @keel-notes/worker`, then `npm run dev -w @keel-notes/web`, and sign up on the sign-up page) in a browser when the change is visible there.
7. **Publishing to a skill library** happens from a committed, clean tree: `npm run publish:skills` writes a copy of the skills to `dist/skills/` with `keel-commit` set to the current commit, ready to upload. Never edit `keel-commit` by hand.

## Done

Done when `npm run check` passes, the example app shows the change working, and every skill in step 4's row agrees with the new behaviour.
