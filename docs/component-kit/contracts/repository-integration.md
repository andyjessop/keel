# Integrate with the Keel repository

## Inspected starting point

The inspected Keel commit is `a2a17abf95178bb66005af7aff0c0b269c7555d0`. The orchestrator must check the actual working tree before using these paths.

| Surface | Observed boundary | Required action |
| --- | --- | --- |
| `packages/design-system/src/behaviours/<name>/` | Existing canonical controllers. | Refactor/extend through the shared runtime; retain one owner. |
| `packages/design-system/src/elements/<name>.ts` | Explicit custom-element entrypoints. | Extend the DOM-only surface and registration metadata. |
| `packages/design-system/src/react/` | Existing framework adapters. | Preserve affected consumers; defer new React APIs. |
| Package root entry | Imports React-oriented components and CSS. | Do not use this entry in the plain-JavaScript suite. |
| `packages/design-system/package.json` | `test` delegates to typecheck; sideEffects currently lists CSS. | Add a real browser command and correct element registration side effects. |
| `packages/design-system/vite.config.ts` | React/Vitest setup says browser provider is deferred. | Establish a separate plain-HTML browser harness without React. |
| Root scripts and repository skills | `npm run check` is the required repository gate. | Integrate the real browser suite and update affected documentation. |

Sources: [package manifest](https://github.com/andyjessop/keel/blob/a2a17abf95178bb66005af7aff0c0b269c7555d0/packages/design-system/package.json), [Vite configuration](https://github.com/andyjessop/keel/blob/a2a17abf95178bb66005af7aff0c0b269c7555d0/packages/design-system/vite.config.ts), [repository instructions](https://github.com/andyjessop/keel/blob/a2a17abf95178bb66005af7aff0c0b269c7555d0/AGENTS.md).

## Suggested concrete paths

Resolve and record these in `implementation/path-map.json` before dispatch. Preserve established package conventions when they already provide an equivalent location.

```text
packages/design-system/src/behaviours/<family>/
packages/design-system/src/elements/<family>.ts
packages/design-system/src/behaviours/shared/
packages/design-system/tests/browser/<family>.spec.js
packages/design-system/tests/browser/support/
packages/design-system/tests/browser/fixture.html
packages/design-system/playwright.config.js
packages/design-system/docs/components/<family>.md
packages/design-system/docs/implementation/
```

Keep existing known spellings such as `combobox` and `listbox` when selecting file/tag names. Do not rename unrelated existing imports for stylistic consistency. `Modal` owns the Dialog part contract in the 55-family manifest; map this to the existing `dialog` implementation deliberately rather than creating two competing modal owners.

## Shared ownership and parallel work

The orchestrator owns the package manifest, lockfile, common machine runtime, shared services, export maps, root/test configuration, browser support helpers, CI and shared documentation. Workers own only their family implementation, element adapter, one browser spec file, family docs and evidence files.

Prefer one worktree per assignment. Give each an immutable base commit, contract hash and dependency set. Integrate sequentially. If a dependency changes, rebase/update the affected assignment and rerun its cases. A shared workspace is acceptable only with enforceable disjoint paths and a single writer for shared files.

Do not run five full three-browser suites simultaneously merely because five implementation workers are active. Use one Playwright worker for a worker's targeted Chromium check, then run the integrated multi-browser suite with a bounded shared budget. The orchestrator may schedule additional targeted engines for a known engine-sensitive issue.

## Build and dependency rules

Use npm and the repository's formatter/linter. Add Playwright Test as the test dependency required by this task, pinned by the lockfile. Use a plain Vite/server entry with no React plugin in the component harness. Build TypeScript implementation modules to browser JavaScript through the existing compatible toolchain; the spec and fixture language remains JavaScript/HTML.

Audit the transitive browser graph, not only import statements in the spec. The graph must not load React, React DOM, React Aria, React Stately, application Redux or any stylesheet. Import scoped `behaviours`/`elements` entries instead of the current package root.

Side-effect registration must survive an actual production bundle. Mark the element registration entrypoints appropriately and prove that importing one results in the expected definition. Avoid an eager import of every component. Preserve and report existing size budgets; measure the actual consumer entrypoint and shared cost before introducing a dependency. Do not reinterpret a historical core-size target as an unmeasured promise that every specialist component costs nothing.

## Migration and documentation

The existing narrow limitations on rich menus, multiselect, calendars and virtualisation are being replaced. Preserve unrelated functionality and CSS. Keep CSS-facing classes/attributes or provide explicit derived compatibility aliases until a separately authorised CSS migration changes them. Do not silently rename selectors relied on by the preserved stylesheet.

Retain existing direct attachment contracts where compatible. If a public DOM or options contract must break to deliver the redesign, record old/new behaviour and update affected repository consumers centrally. New React features remain deferred; existing adapters may need a bounded compatibility update to continue using the canonical controllers.

Follow the repository's framework-change procedure: update the affected package docs, examples and skills in the same change. Read the actual local skill instructions. Application state/store rules remain relevant to applications; generic DOM controls do not acquire application Redux ownership merely because those rules exist.

Do not teach untested code shapes in skills. Keep stable rule numbers and leave published commit metadata to the existing publishing workflow. Local implementation does not require a deployment or package publication.

## Commands and CI

Create concrete package scripts for the full browser suite and a targeted family run. Record the chosen commands in the path map and assignments. Wire CI to install the supported Playwright browsers and execute the actual spec directory. Fail on an empty component suite, missing manifest family, skipped required case or missing requirement mapping.

Keep logs that distinguish typecheck, unit tests, browser tests and build. Report command exit statuses. Do not let a script named `test` pass only because it ran TypeScript.
