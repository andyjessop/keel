# Playwright reference harness

This directory is the executable infrastructure reference for the Keel component implementation assignment. It contains no implemented Keel component. The small `harness-probe` element exists only to verify the page lifecycle, native interaction, timer control and cleanup mechanism.

Read [the browser test contract](../contracts/browser-tests.md) before adapting it.

## Run the infrastructure proof

For an independent run, install the pinned reference dependency. From the extracted kit root:

```sh
npm --prefix testing install
npm --prefix testing run browsers
npm --prefix testing test
```

The config serves the kit through a small local HTTP server and runs the proof in all three engines. To run only Chromium, use `npm --prefix testing run test:chromium`. The server serves browser JavaScript as written; it does not compile TypeScript or resolve package-name imports. When integrating into Keel, use the repository's compatible installed Playwright version and lockfile, and replace the server wiring with the existing browser build or development server once in the infrastructure task. Do not create an independent nested toolchain inside the production package merely because this standalone reference has its own package manifest.

Each component receives its own canonical `.spec.js` file. Copy the assignment template, bind its real browser entry and resource diagnostics, and replace the illustrative fixture and case with its explicit contract.

## Lifecycle

`componentFile(test, options)` must be called once at file scope. It installs the file's `beforeAll`, `beforeEach`, `afterEach` and `afterAll` hooks.

- `beforeAll` creates one context and page, navigates once, imports the entry once and waits for its registered tags.
- `mount(html, initialise?)` replaces the persistent fixture's `innerHTML`. It sets structured properties while detached and connects the prepared fixture.
- `unmount()` removes the children and checks real component resource release.
- `afterEach` checks styles, disconnect cleanup, document state and browser errors.
- `afterAll` closes the file's context.

Tests use `suite.page`; they do not request the built-in per-test page fixture. Failures cause normal Playwright worker replacement, so `beforeAll` runs again for the new attempt. This is intentional.

## Integration points

| Option | Required use |
| --- | --- |
| `entry` | Real browser module URL for the assigned component |
| `tags` | Tags the entry must register |
| `verifyReleased(page)` | Assert the read-only shared resource ledger's detached baseline for scripted components |
| `scripted` | Defaults to true when an entry or tag is supplied; only a contractually native-only family can set false |
| `styleOwnership` | Exact selectors and functional geometry properties owned by the implementation |
| `controlledClock` | Install and pause a clock before entry import when timer boundaries are tested |
| `contextOptions` | Explicit per-file overrides for the manually created context |

Context settings are taken from `use.contextOptions`, then the helper's `contextOptions`. Settings placed elsewhere in `use` do not automatically configure this manually created context. Put viewport, locale, timezone, touch and motion settings in that object. `use.browserName` still chooses the browser fixture. Tracing is managed by the helper because the context is manually owned.

Use `trackHostCleanup(async () => ...)` for test-owned routes, listeners, temporary frames or context overrides. The cleanup runs after component disconnection and its resource check. It must not dispose of component resources on its behalf.

Keep API and module names in the template as placeholders until the infrastructure owner resolves them against the checked-out repository. No component worker should independently alter those shared paths.

## Test speed

Within a successful file attempt there is one navigation and one component entry import. Test cases replace only the fixture. Separate files remain parallel. The proof checks reuse, fresh values, pre-connection property configuration, precise timers, stale timer cancellation, repeated mounting and rejection of fixture styling.

The proof does not certify arbitrary resource leak detection, exhaustive race coverage, real assistive technology output or the eventual Keel implementation. Those depend on the component contracts and the diagnostics wired into the infrastructure.

