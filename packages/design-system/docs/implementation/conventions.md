# Keel component conventions

Revision 1. Owner: the implementation orchestrator. These are the repository-specific decisions that every frozen family contract builds on. They resolve the routine choices left open by the kit's shared rules (`docs/component-kit/contracts/shared-rules.md`), which remain authoritative where this file is silent. A worker that needs something this file does not settle returns a contract issue; it does not invent a local rule.

## 1. Paths

| What | Path (relative to `packages/design-system/`) |
| --- | --- |
| Canonical controller | `src/behaviours/<family>/index.ts` (more files in that directory are allowed) |
| Element adapter | `src/elements/<family>.ts` |
| Browser spec (one per family) | `tests/browser/<family>.spec.js` |
| Family documentation | `docs/components/<family>.md` |
| Frozen contract | `docs/implementation/contracts/<family>.md` |
| Worker report | `docs/implementation/reports/<family>.json` |
| Shared runtime and services | `src/internal/*.ts` (orchestrator-owned) |
| Element base | `src/elements/base.ts` (orchestrator-owned) |
| Test support | `tests/browser/support/*` (orchestrator-owned) |

Exceptions that preserve existing paths: the **modal** family keeps `src/behaviours/dialog/`, `src/elements/dialog.ts` and the tag `ui-dialog`; its spec is `tests/browser/modal.spec.js`. Families with an existing React adapter (`menu`, `popover`, `tooltip`, `tabs`, `tree`, `combobox`, `modal` → `src/react/dialog.tsx` and `confirm-dialog.tsx`, `toast`) may make the bounded compatibility edits to that adapter needed to keep it compiling and behaving; they add no new React API.

Shared capabilities assigned to a family (frozen in that family's contract, reviewed by the orchestrator, then consumed by dependants through their public interface):

| Module | Owner family | Consumers |
| --- | --- | --- |
| `src/internal/dnd.ts` (drag sessions, drop targets, keyboard drag, transfer model) | `drop-zone` | listbox, grid-list, table, tree, virtualizer |
| `src/internal/virtual.ts` (layouts, visible range, recycling identity) | `virtualizer` | table, tree, and any collection that opts in |
| `src/internal/color.ts` (colour value model, parsing, channels, formatting) | `color-swatch` | every colour family |

## 2. Tags, modules and registration

- Tag: `ui-<family>` (modal: `ui-dialog`). Families whose contract is fully met by native or declarative HTML have no element; their contract says so.
- The element module exports its class and calls `register(tag, Class)` from `src/elements/base.ts`. It imports nothing that touches React, Redux or CSS.
- The behaviour module exports `attach<Family>(root, options)` and its types. It must be importable without a DOM: no top-level `window`, `document`, `HTMLElement` or registration.
- The orchestrator adds package `exports` entries (`./behaviours/<family>`, `./elements/<family>`) at integration. Workers do not edit `package.json`.

## 3. Markup

- Parts are marked `data-ui-part="<name>"` (lower kebab case). Use `part`, `optionalPart` and `owned` from `src/internal/controller.ts`; they exclude parts inside nested instance roots (`[data-ui-root]` or any `ui-*` element).
- Collection items carry `data-ui-key` (stable, unique within the instance, non-empty). Array position is never identity. Use `scanCollection` from `src/internal/collection.ts`. Duplicate or missing keys are invalid input: direct attachment throws a `CollectionError`; an element reports it (see §6) and stays unready.
- Existing `data-ui-value` identities (tabs, combobox options, tree items) remain accepted as compatibility aliases where the family contract says so.
- `data-ui-text` overrides an item's text label for typeahead and announcements.
- Item disabled state: native `disabled`, `aria-disabled="true"` or `data-ui-disabled` (host-owned).
- IDs: the host supplies IDs where a relationship needs one (`aria-controls`, `aria-labelledby`, active descendants). A contract may allow the controller to generate a missing ID; generated IDs use the prefix `ui-<family>-` plus a per-document counter, are controller-owned and are removed on destroy.

## 4. Options, attributes and events

- Options are camelCase. Scalar attributes are kebab-case and map to one option field each (`default-value` → `defaultValue`). Booleans use presence. Structured values (sets, dates, arrays, functions) are options only, never JSON attributes.
- Precedence and update semantics are implemented by `UiElement` (§6): explicit `.options` field, then attribute, then default; a later attribute change updates its field; a later `.options` assignment is a new complete snapshot.
- `update(options)` replaces the complete snapshot; omitted fields revert to defaults. Control mode (controlled when the value field is not `undefined`) is fixed for an attachment; an `update` that switches it is rejected and leaves state unchanged.
- Direct attachment takes notification callbacks in options (`onValueChange`, `onOpenChange`, `onAction`, …). Returning `false` from a request callback rejects an uncontrolled commit. The element replaces callbacks with DOM events: `eventOptions()` returns callbacks that call `emit(this, name, detail)` and return its boolean, so `preventDefault()` is the element-side rejection.
- Event names come only from `UI_EVENTS` in `src/internal/events.ts`. Request details are `{value, reason, originalEvent?}` plus the family's declared fields. A contract that needs a new name lists it as a contract issue; the orchestrator registers it.
- Committed-change notifications (`ui-value-change`), where a contract declares them, fire only after a real accepted change, never for `update()`.

## 5. Machines and resources

- Every added interaction and lifecycle runs through `defineMachine`/`createOwner` (`src/internal/machine.ts`). One owner per independent lifecycle; owners message each other with events. Guards and transitions are pure; DOM reads happen in effects that report observations as events.
- Every attachment starts with `lifetime(root, family)`, which counts the attachment, writes `data-ui-root`, and restores owned attributes and styles conditionally on destroy. All listeners, timers, frames, observers, pointer captures, subscriptions and async operations go through the lifetime (it is a `Scope`) or a child scope. Anything acquired directly is a defect: the suite's `expectReleased` detects it.
- An owner must stop when its lifetime ends: `life.defer(() => owner.stop())`, or route destroy through a `DESTROY` event whose effect stops the owner and destroys the lifetime.
- Async host work uses `life.operation()`; compare the operation id (or a generation in context) before committing a result.
- Shared services to use rather than reimplement: `press.ts` (K02), `modality.ts` (K04), `navigation.ts` (K05, K06, typeahead), `collection.ts` (K08, K09), `field.ts` (K12, K13), `overlay.ts` (K14 to K16), `announce.ts` (K17), `locale.ts` (K19), `date.ts` (K20), `gesture.ts` (K21), `presence.ts` (K24), `state.ts` (K29). If one lacks something you need, return a contract issue with the proposed interface; do not fork it.
- Write owned text and form values with `setText`/`setValue` (only on change). Engines differ on whether identical writes produce mutations.

## 6. Elements

- Subclass `UiElement<Options, Handle>` from `src/elements/base.ts`. Implement `family`, `partsComplete()`, `structure()` (identities of required structural parts; a change reattaches), `attachController(options)`, `eventOptions()` and, where the contract preserves uncontrolled values across reconnect, `preserve(handle, options)`.
- Declare scalar attributes in `static attributeOptions` and extra subtree attributes that require reconciliation in `static observedSubtreeAttributes`. Do not observe attributes the controller itself writes.
- Family commands (`show()`, `hide()`, `clear()`, …) are methods that proxy to `this.handle`.
- The base projects `data-ui-ready`, waits for parts, recovers properties assigned before upgrade, batches mutations, and on invalid structure reports the error with `reportError` and stays `data-ui-ready="false"` until the structure is fixed. Tests consume that error with `suite.consumeBrowserErrors(pattern)`.

## 7. Public state

Use `projectTokens`, `projectActivity` and `projectExtension` from `src/internal/state.ts`. Common tokens are fixed. Extension attributes are listed in `STATE_EXTENSIONS`; a new one is a contract issue. Each contract states the subject element and meaning of every projection it writes.

## 8. Styles

Controllers write only functional geometry listed in the family contract's style ownership table, through `life.style`, using longhand properties. Popup positioning writes exactly `POSITION_STYLE_PROPERTIES` from `src/internal/overlay.ts`. The spec's `styleOwnership` lists the same selector/property pairs. No colours, fonts, borders or decorative transforms.

## 9. Browser tests

- One file, `tests/browser/<family>.spec.js`, plain JavaScript, using `componentFile` from `./support/component-file.js` and `expectReleased` from `./support/diagnostics.js` as `verifyReleased`.
- Entry: `/build/elements/<family>.js` for element families, `/build/behaviours/<family>.js` for direct-attachment-only families. Native-only families import nothing and pass `scripted: false`.
- Test titles begin with the requirement ID: `"BUTTON-004 submit button keeps submitter name and value"`. One requirement may have several cases; each title still starts with its ID. Requirements a contract adds use IDs from `<FAMILY>-101` upward.
- No `test.skip`, `test.fixme`, `test.fail`, `test.only`, `describe.serial`, `waitForTimeout` or `force: true`. Use the controlled clock (`controlledClock: true`, `suite.advance`) for timers.
- Listeners and globals a case adds outside the fixture must be removed by `suite.trackHostCleanup`. Prefer listeners on elements inside the fixture, which disappear with it.
- Record engine differences in the case with a comment and keep an assertion for every engine.

## 10. Commands

From a worktree root (`<worktree>`), after `ln -s /Users/andy/dev/keel/node_modules node_modules` once:

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=<port> KEEL_TEST_OUTPUT=test-results/<family> npx playwright test -c playwright.config.js tests/browser/<family>.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=<port> KEEL_TEST_OUTPUT=test-results/<family> npx playwright test -c playwright.config.js tests/browser/<family>.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/<family> src/elements/<family>.ts tests/browser/<family>.spec.js
```

Each worker uses the port in its assignment. Run the whole three-engine file before returning, with one Playwright worker.
