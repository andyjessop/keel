# Orchestrating the component implementation

This file is the starting point for whoever coordinates the rest of the component system. It records how the work runs now (process revision 2), where everything lives, what state the families are in and what is left. Read it, `status.json` and `worker-lessons.md`; do not replay earlier conversations.

## What the work is

The kit in `docs/component-kit/` (repository root) defines 55 component families, with React Aria at commit `aadf9e27` as the behavioural baseline. Each family is a flat-machine controller in `src/behaviours/<family>/`, a thin custom element in `src/elements/<family>.ts`, a Playwright spec in `tests/browser/<family>.spec.js` run in Chromium, Firefox and WebKit, a consumer doc in `docs/components/<family>.md`, and a contract in `docs/implementation/contracts/<family>.md`. All work lands on the branch `components/implementation`; each family is built on `comp/<family>` in `.worktrees/<family>`.

## Why the process changed (process revision 2)

The first process cost too much per family. Every worker read the whole shared runtime and several long contracts, wrote a contract of about 1,000 lines with a matrix of up to 340 cases, stopped for a freeze, then implemented. Workers and the orchestrator each ran three-engine test sets several times per family, and the orchestrator ran on a very large conversation. Revision 2 keeps the quality bar (source parity, every requirement tested in three engines, honest evidence) and removes the repetition.

## How a family runs now

1. **Dispatch.** `python3 docs/implementation/tools/dispatch.py <family>` (from `packages/design-system`, on `components/implementation` with a clean tree) creates the worktree, branch, assignment and source slice. Write a few lines of family notes (closest integrated family, dependencies to compose, anything the brief makes unusual), then `python3 docs/implementation/tools/prompt.py <family> <notes-file>` prints the worker prompt. Commit the new assignment file.
2. **Worker.** One agent, `model: haiku`, `effort: high`, run in the background. It writes a short contract (about 300 lines, one to three cases per requirement), implements, tests in Chromium while developing, runs Firefox and WebKit once at the end, and reports in at most 40 lines. It stops early only for an orchestrator decision: a shared-file change, a new registered event, token or extension, or a brief-versus-source conflict.
3. **Review.** Read the report and the contract's decisions section, not the whole contract. Check the decisions against `worker-lessons.md`. Answer by `SendMessage`. Ask for more cases only where a requirement has none or an assertion cannot fail.
4. **Merge.** `git merge --no-ff comp/<family>`, `python3 docs/implementation/tools/exports.py <family>`, `npx tsc -p tsconfig.json --noEmit`, `npm run build:browser`, `npm run check:registration`. Append an "Orchestrator correction (revision N)" section to the contract for any decision taken after the freeze, set the family to `integrated` in `status.json`, and commit. Do not run an integration test set per family.
5. **Verify in batches.** After every three or four merges, and before any shared-code change lands on top of others, run the full suite on a quiet machine: `npm run test:browser` (builds, checks registration, runs every spec one engine at a time, then the gate). Read failures from the per-engine JSON reports. A WebKit case failing with "No pointerdown reached the target" is the known input loss under load (D-039); rerun that case alone. A clean run is recorded with `python3 docs/implementation/tools/record.py <log> <families...>` (families as separate arguments), which marks them `verified`.
6. **Shared code.** Shared fixes are made centrally (by the orchestrator or by a worker with explicit approval), with a FOUNDATION case where the shared runtime changes, and then the specs of the families that use the changed module are run once per engine.

WebKit input (D-073): the shared helpers `pointerPress` and `pointerPressAt` reset the stuck pointer after a native drag, aim (wait for a `pointermove` at the exact point) and verify the target before pressing, because Playwright's WebKit on macOS keeps a dragged pointer active and intermittently maps coordinates to drifted or NaN positions. With them, a full run passes in all three engines with two workers each, on a machine that is not quiet. Specs should press through these helpers rather than `page.mouse` directly. A full run with the gate: build, `check:registration`, `KEEL_BROWSER_PROJECTS=chromium,firefox KEEL_BROWSER_WORKERS=2 node scripts/run-browser-suite.mjs`, the same for `webkit`, then `npm run check:suite`.

Up to five workers run at once. Test ports come from `path-map.json`; engines run one at a time with one worker (D-048).

## State on 2026-11-30 (after the batch run at a640f2b)

- **Verified (29):** button, calendar, checkbox, checkbox-group, color-swatch, combobox, date-field, disclosure, disclosure-group, drop-zone, form, grid-list, group, listbox, menu, modal, popover, radio-group, range-calendar, search-field, select, slider, switch, tabs, text-field, toggle-button, toggle-button-group, tooltip, virtualizer. The last full run passed 6,299 cases in each of Chromium, Firefox and WebKit, and the gate passed for all 29 (`verification.json`). 827 of 1,162 tracked requirements are verified; the rest belong to pending families.
- **In flight:** none. The previous orchestrator session finished every worker it started.
- **Pending (26), ready now:** autocomplete, color-area, color-slider, color-swatch-picker, date-picker, date-range-picker, file-trigger, link, meter, number-field, preview-trigger, progress-bar, separator, sheet, table, tag-group, time-field, toast, token-field, toolbar, tree.
- **Pending, waiting:** breadcrumbs (link); color-field (number-field); color-wheel (color-area); color-picker (color-area, color-field, color-slider, color-swatch-picker, color-wheel); navigation-tree (link, tree).
- **Suggested order:** table and tree first (largest, and they exercise the virtualizer's partly covered rows), with number-field, link and color-area alongside so their dependants unblock; then the date pickers and time-field; then the small families; the colour chain last.
- **Watch in full runs:** LISTBOX-101 "the highlight is scrolled into view" failed once in WebKit during a full run and passed 20 of 20 alone; LISTBOX-114 failed twice during group's work. Neither is attributed yet.

## Settled shared decisions to know

`decisions.json` is the record; these are the ones workers most often need: D-038 (refused update keeps the snapshot and throws), D-043 (WebKit keeps buttons out of the Tab order), D-047 (`pointerPress` helpers), D-048 (one engine at a time), D-056 (state tokens merge per element), D-065 (form field group mode), D-066 (`src/internal/native-button.ts`), D-067 (`ui-submit-request`), D-068 (`life.tokens` for ARIA reference lists), D-069 (`ui-value-commit`), D-070 (manual form fields observe focus and validity).

## Follow-ups not yet done

- Virtualizer TableLayout parity: `src/internal/virtual.ts` sets `allowOverflow` on table header columns, the header wrapper, body rows and body cells, which the pinned TableLayout.ts does not (table contract pass 3 review). Decide whether to align with the source (sticky body columns would then clip, as in the source) or record the difference.
- The legacy `src/elements/lifecycle.ts`, `src/elements/register.ts` and `src/internal/position.ts` are no longer used by tree; remove them once toast is migrated.
- A full verification run of the 11 integrated families (and those merged after).
- Toggle-button-group: defer an item's remount when `selectionMode` changes inside its own request handler (contract revision 3, A-R3-2).
- Text-field: adopt the DOM value in `PROPOSE` when uncontrolled (search-field contract revision 2, A-R2-2).
- Virtualizer rows only partly covered (contract revision 2, A-R2-1): cover them through table and tree.
- Edge auto-scroll during a drag belongs to `dnd.ts` (virtualizer CI-12, grid-list G-6).
- Listbox and grid-list adopting the virtualizer for virtualised modes (after table and tree).
- Remove the legacy `src/internal/position.ts`, `src/elements/lifecycle.ts` and `src/elements/register.ts` once tree and toast are migrated; update the Tree, Dialog and Toast sections of `docs/contracts.md` as those land.
- Legacy React exports in `src/native/controls.tsx` (Radio, RadioGroup, ToggleButton) are untouched; decide their migration.

## When every family is in

Run the root `npm run check` and report each command's exit status; update the skills that describe the design system (`keel-framework-change` lists them, including keel-styling and keel-components) and the README in the same commit; write the final report (family inventory, commits, per-browser results, requirement-to-test report from `test-results/browser/requirements-report.json`, registration and no-React checks, docs and migration, bundle sizes, assurance boundaries).
