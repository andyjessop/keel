# Browser test contract

## Required outcome

Each component family has one canonical `<component-id>.spec.js` file. Its tests run against the real browser build of the component in plain HTML and JavaScript. They exercise the custom element or native composition through its public DOM contract. They do not mount React, import React Aria, or use jsdom.

Use one manually owned `BrowserContext` and one fixture `Page` per spec file, browser project and worker attempt. Load the harness document and component module once in `beforeAll`. Replace `#fixture.innerHTML` between cases. Run tests sequentially within the file and run different files in parallel.

A failed test causes Playwright to discard its worker and start another. The next test can therefore require another `beforeAll` and another page. This is the supported failure boundary, not a reason to share a page across workers or suppress a failure. [Playwright retries](https://playwright.dev/docs/test-retries), [parallelism](https://playwright.dev/docs/test-parallel).

## One file and one owner

The component contract selects the canonical file. Keep all of its behavioural variants, lifecycle cases and owned integration scenarios in that file. A family such as Modal can own subordinate Dialog parts when the manifest assigns them together. Shared test helpers may provide mounting, diagnostics or assertions; they must not conceal the component's requirement-to-case mapping.

Tests use the page returned by `componentFile`. Do not destructure Playwright's normal per-test `{ page }` or `{ context }` fixtures. Those fixtures create isolated objects for each test and defeat this lifecycle. The shared `browser` fixture belongs in `beforeAll`. [Fixtures](https://playwright.dev/docs/test-fixtures).

Configure `fullyParallel: false` and `test.describe.configure({mode: 'default'})`. Do not use `mode: 'serial'`: it introduces a skip cascade after a failure. Do not use `mode: 'parallel'` inside a component file: parallel cases cannot share the page. Each test must pass alone and in the full file. A test may not rely on the preceding test's values, registrations, event log or focus position.

The same file can run under different projects for browser engines, touch capability, locale or motion policy. Each project gets its own file page. Project-specific cases must have a declared applicability rule; an unsupported capability remains an explicit evidence gap.

## The unstyled boundary

Load no Keel stylesheet, reset, theme, animation stylesheet, font package or test-authored styling. The browser's own user-agent styles remain active. Fixture HTML may not contain `style` attributes, `<style>`, stylesheet links or executable scripts. Set properties and listeners from ordinary test JavaScript. Scripts inserted with `innerHTML` are not an initialisation mechanism.

Use content and native attributes, such as `size`, `rows`, `cols`, `width` or `height` on elements that support them, when they supply meaningful intrinsic geometry. Do not invent dimensions through CSS merely to make a test pass.

Functional inline geometry written by the component remains part of its implementation contract. Examples include positioning a popup, sizing a virtualised surface and placing recycled items. Every permitted selector/property pair must appear in the component's style ownership table and the harness `styleOwnership` allowlist. Colours, typography, borders, visual tone and decorative transforms are outside this exception. A test cannot write these geometry styles on behalf of the implementation.

A geometry case without a meaningful unstyled fixture is unresolved coverage. Record the precise constraint and the smallest additional environment it needs. Do not replace real measurement with mocked rectangles and report geometry conformance. Do not remove virtualisation, pointer adjustment, collision handling or sheet gestures from the requirement set to obtain a green suite.

## Reference harness

The `testing/` directory supplies:

| File | Purpose |
| --- | --- |
| `harness.html` | Plain document with before/after focus sentinels and a persistent `#fixture` |
| `component-file.js` | File-scoped context/page lifecycle, mounting, cleanup checks and failure traces |
| `playwright.config.js` | Three desktop engine projects, file parallelism, zero retries and five worker slots |
| `serve.js` | Small reference server for already-built browser JavaScript |
| `component.spec.template.js` | Assignment template, excluded from test discovery |
| `harness-probe.js` and `specs/harness-proof.spec.js` | Infrastructure verification only; these are not implemented Keel components |

Adapt paths to the checked-out Keel repository once, in the infrastructure task. Reuse the repository's installed Playwright version if it supports the required APIs. If it does not, record and make the bounded infrastructure change before dispatching component workers. The reference server does not compile TypeScript; use the existing build or development server for the actual package.

The API is:

```js
const suite = componentFile(test, {
  entry: '/built/path/to/component.js',
  tags: ['ui-component'],
  controlledClock: false,
  styleOwnership: [],
  verifyReleased: async page => {
    // Compare read-only resource diagnostics with the declared detached baseline.
  },
  contextOptions: {}
});
```

`entry` is imported once. `tags` names the definitions required before ordinary cases begin. `suite.page` and `suite.context` expose the file-owned objects. `suite.mount(html, initialise?)` replaces the fixture. `suite.unmount()` removes its children and verifies released resources. `suite.trackHostCleanup(fn)` registers test-owned cleanup. `suite.advance(milliseconds)` advances an installed controlled clock.

`mount` temporarily detaches the empty fixture container, assigns its `innerHTML`, runs `initialise(fixtureHandle, page)`, and reconnects that same container. This lets a test set structured `.options` before the component's first connection:

```js
await suite.mount(markup, async fixture => {
  await fixture.evaluate(root => {
    root.querySelector('ui-component').options = {
      value: 'initial',
      disabled: false
    };
  });
});
```

The component instances are new for each case. The page, document, imported modules and custom element registry persist. Tests for changes to an already-connected structure must perform that operation explicitly inside their case.

## Reset and cleanup contract

Removing the fixture must exercise `disconnectedCallback` and the real controller cleanup path. Do not call a test-only global reset or `destroyAll()` first. Do not blanket-cancel timers, remove component listeners, clear its stores or close its overlays from the harness. Those actions would conceal a lifecycle defect.

The required order is:

1. Inspect the mounted document for forbidden styles.
2. Remove fixture children through `innerHTML = ''`.
3. Allow browser microtasks and mutation delivery to run.
4. Read resource diagnostics and assert the detached baseline.
5. Check late events and stale work in the cases that own those requirements.
6. Remove test-owned listeners, routes, stubs and other host resources.
7. Verify persistent harness document invariants and browser errors.
8. Retain a trace when a case or cleanup check fails.

Resource diagnostics belong to a read-only test-support entry shared by the machine and service infrastructure. They must account for actual acquisitions and releases: instances, document subscriptions, timers, observers, animation frames, captures and in-flight operations as applicable. A documented document service can remain at its baseline between cases. Its subscriber count must still return to baseline. Reading diagnostics must not dispose of anything or manufacture zero counts.

The reference harness accepts `verifyReleased(page)` so the infrastructure owner can bind it to that entry. An entry URL or nonempty tag list makes the file scripted by default; omitting the callback then fails during test registration. A native-only family can omit the probe and explicitly use `scripted: false` when it imports a stateless entry. Every scripted family must supply a real read-only assertion before its assignment is accepted. An empty callback does not meet the contract.

Resource counts supplement observable tests. Include cases that remove a pending component, resolve its old promise, advance past its former timer deadline, dispatch the relevant document event, and mount a replacement with the same public IDs. Assert that the replacement does not receive old changes or duplicate requests. Resource counters alone do not prove that a late callback has lost its authority.

The harness preserves outside-fixture focus sentinels and checks body children, document/body attributes, storage, open native surfaces and unexpected additional pages. Tests that intentionally change host state must register exact cleanup with `trackHostCleanup`. Do not reset an entire environment to conceal an unaccounted mutation. Keep host event observers attached until disconnection and resource checks have completed.

A normal remount must not navigate, reload, call `page.setContent`, create a new context or create a new fixture page. A case can create and close a real auxiliary popup when a navigation requirement needs one; the persistent fixture page remains the same and the context must return to one page. An iframe can test document adoption or navigation without replacing the fixture document when the component contract calls for that boundary.

## Custom element registration and upgrade

A custom element definition cannot be removed from its registry. Do not attempt to reset it between tests or register a different implementation under an existing tag. Import the production entry once. Repeated dynamic imports use the same module identity; adding query strings to force another implementation is forbidden.

Test ordinary detach/reconnect using the actual registered tag. For properties assigned before upgrade, reserve an unregistered test tag and register a subclass of the exported production element class after setting its properties. The component must execute the same property recovery path. Use each reserved tag once per file attempt and test the production registration module separately in the same canonical spec. If the implementation cannot support this probe faithfully, describe and use an isolated iframe realm within the existing page; do not silently omit upgrade coverage.

Tests that need the element to start with incomplete markup must mount that state explicitly. The harness does not automatically wait for `data-ui-ready="true"` because readiness failure and delayed part availability are themselves required cases.

## Input and observable assertions

Prefer accessible locators: `getByRole`, `getByLabel` and named parts where the public contract requires them. Role locators are useful evidence of role and name exposure; they are not a screen reader test. [Locators](https://playwright.dev/docs/locators).

Use browser actions for user interaction: keyboard presses, pointer movement/down/up, clicks, touch taps when supported, file chooser handling and native form submission. Playwright's actionability checks detect hidden, disabled, obscured or inert targets. Do not use `force: true` to bypass a failure unless the requirement explicitly tests that bypass and a separate normal interaction case remains. [Auto-waiting](https://playwright.dev/docs/actionability).

Use `evaluate` for host configuration, assertions requiring DOM APIs, native API operations and deliberate lifecycle changes. A synthetic `dispatchEvent` is appropriate for a named adapter-input case, such as an IME composition sequence, but does not prove trusted user activation, operating-system IME, physical touch, drag data transfer or assistive technology behaviour. Label those boundaries.

Assert the observable result:

- Accessible roles, names, descriptions and relationships.
- DOM focus, tab order and active descendant validity.
- Committed values, edit buffers, native properties and submitted `FormData`.
- Event name, detail, reason, order, bubbling, composition, cancellation and exact count.
- Authoritative browser visibility and agreed public state attributes.
- Dynamic item identity and focus recovery.
- Ownership after a controlled request is accepted, rejected or delayed.
- Resource release, absence of stale changes, and permitted geometry.

Do not accept a machine state name or a data attribute as the only assertion that a behavioural requirement passed. Do not invoke private transition methods to put the widget into the expected state. Reach states through public options, native observations and user interactions.

## Time, promises and competing events

Use web-first assertions and explicit completion signals. Do not add `waitForTimeout` or arbitrary sleeps. An acknowledgement of module registration is different from readiness of required parts or completion of a particular operation.

Install Playwright's clock once, before importing a component that captures timer functions. Keep that clock for the file. Use `runFor` to execute scheduled callbacks across an interval; use `fastForward` only for a case that specifically models jumping over time. Do not move the clock backwards between cases. Select a deterministic date/timezone in date-sensitive cases. [Clock guide](https://playwright.dev/docs/clock), [clock API](https://playwright.dev/docs/api/class-clock).

Use host-owned deferred promises or real routed responses for asynchronous operations. Test request A followed by request B, then resolve A last. Test both orders of completion and cancellation, close and reopen, host update and blur, removal and event delivery. Rejected host work must be handled without an unhandled promise rejection. A request timeout must not silently transfer value ownership.

Keep cleanup evidence before removing network routes or host observers. Aborting a route from the test before checking the component's cancellation would mask an implementation defect.

## Coverage model

“Every variant and state” means an explicit finite contract matrix with no unassigned supported case. It cannot mean every possible string, number, event history or combination of asynchronous timings.

Before implementation, record requirement IDs and the tests that will establish them. Expand any composite acceptance item into independently observable cases. For each family include:

| Dimension | Required cases |
| --- | --- |
| Public configuration | Every enum value and supported mode; omitted/default, explicit false/empty, boundaries and invalid values |
| Values | Controlled and uncontrolled channels independently; null/empty, initial defaults, external update, rejection, reset and serialisation |
| States | Every reachable machine state and public projection; combinations that change permissions or meaning |
| Transitions | Every legal transition, guard outcome and documented ignored/rejected event; cleanup on each relevant exit |
| Input | Keyboard, pointer, touch where relevant, repeated input, modifiers, composition and cancellation |
| Structure | Empty, one item, several items, disabled items, nested roots, missing parts, late parts and dynamic updates |
| Environment | LTR/RTL, supported locales, engine differences, reduced motion and applicable input capability |
| Concurrency | Superseded work, duplicate completion, cancellation races, disconnect/reconnect and replacement identity |
| Composition | Required nested families, native forms, external labels and the family-owned integration scenarios |

A Cartesian product is appropriate when the domain is genuinely small. For larger domains, cover every individual value and every interaction of dimensions that changes behaviour. Pairwise generation can supplement the matrix; it cannot replace a specific three-way interaction already identified by the contract. Use boundaries and representative equivalence classes for unbounded values. Add bounded model-generated event sequences where they exercise real browser outcomes; record the bound and seed.

A coverage row has a requirement ID, case IDs, browser/project applicability and a result. It must end as passing evidence or a named unresolved gap. An unsupported case is not counted as passing because it was skipped. A proposed deviation remains visible and does not establish literal upstream parity for that behaviour.

## Browser projects and execution

The merge gate runs the canonical component files in Chromium, Firefox and WebKit. Keep versions pinned through the repository lockfile and the corresponding Playwright browser installation. Use additional project configurations for touch or locale cases whose context-level settings differ. Mobile emulation does not establish physical Safari/iOS or screen reader conformance. [Projects](https://playwright.dev/docs/test-projects).

Five coding agents and five Playwright workers are separate limits. Give each concurrent worktree a unique server port and output directory. During implementation an agent runs only its assigned file, normally with one browser worker. The orchestrator runs the integrated suite with a bounded worker pool. Do not let five agents each launch the entire suite with five workers.

Use zero retries for acceptance. A diagnostic rerun can help investigate a failure but does not turn a first-run failure into accepted evidence. Keep console errors, unhandled errors, timeouts, warnings that reveal invalid semantics and failed cleanup visible. Record exact commands, browser versions, test counts and results.

Module and page reuse remove repeated setup costs. The actual speed also depends on component behaviour, diagnostics, browser startup and test count. Measure the suite rather than promising a duration before it exists.

## Completion gate

A component is complete only when its explicit contract is implemented, every required coverage row has evidence, its canonical spec passes in the required projects, cleanup passes, and the integrated suite remains green. A collection of smoke tests or snapshots does not meet that gate.

A completed browser suite establishes the declared automated checks. Separate manual assistive technology and physical-device checks remain named validation work where the requirements depend on them. Do not claim universal accessibility or full browser-equivalent behaviour from synthetic events alone.

