# Audit of the original React layer, and how it fits the CSS system

Audited at `main`, commit `a2a17ab`, which is the state of `packages/design-system` before the 55-family component work (370 commits on `components/implementation`). The baseline is checked out read-only in `.worktrees/baseline`. Everything below was measured or read from the code, except where it says "judgement".

## 1. The short version

1. **The original idea was sound and small, and it worked.** Native HTML plus CSS for ordinary controls; eight small TypeScript controllers for the things HTML can't do (menu, popover, tabs, tooltip, combobox, tree, dialog, toast); React attaching those controllers. The eight controllers together were **23 KB minified, 7.6 KB gzipped**. The CSS was 131 KB raw, 24 KB gzipped, including a default theme.
2. **The CSS has not changed at all.** There is no diff in `src/styles` between the baseline and today, and none in `src/native`. We kept the old CSS and never updated it for the new work.
3. **The new work does not use that CSS pattern.** The old CSS styles `.ui-*` classes, `data-variant`, `data-tone` and `aria-*`. The 55 new families write no classes and no CSS. They emit `data-ui-state` tokens and `data-ui-part` instead. Not one of the 55 consumer docs uses an old `ui-*` class in its examples. So the new families have **no CSS at all**, and the old CSS doesn't match their markup.
4. **The old React components now sit on top of the new, much heavier controllers.** The same eight names (combobox, dialog, menu, popover, tabs, toast, tooltip, tree) went from 23 KB / 7.6 KB gz to 454 KB / 131 KB gz, about twenty times. That is the largest single cause of the size you asked about.
5. **The two apps only use seven components:** `Empty`, `Alert`, `Button`, `Stack`, `TextField`, `Typography` and `Table`, and they style themselves in `@layer app` with `--ui-*` tokens. The minimal idea already covers everything the apps need today.

## 2. What the baseline was

The package README states the intent in its first lines: a CSS-first library where native HTML covers ordinary controls, small controllers implement menus, tabs, tooltips, comboboxes, native overlays and notifications, React attaches the controllers directly, and light-DOM custom elements are optional.

| Layer | Folder | Size (source) | What it holds |
| --- | --- | --- | --- |
| CSS | `src/styles` | 140 KB | 8 files, a 30 KB token file, 2 themes |
| Native React wrappers | `src/native` | 30 KB | about 55 thin components: set a class and a `data-` attribute on a native element |
| Controllers | `src/behaviours` | 49 KB | menu, popover, tabs, tooltip, combobox, tree, dialog, toast |
| React adapters | `src/react` | 50 KB | one small file per controller, plus charts (about half of the 50 KB) |
| Custom elements | `src/elements` | 23 KB | optional wrappers around the same controllers |
| Extras | `src/extra` | 10 KB | TransferList, DataTable, TreeView, DatePicker, TimePicker, Masonry; documented limits |

A React adapter such as `menu.tsx` is about 70 lines. It renders the markup (a trigger button and a popover list with `ui-button`, `ui-popup` and `ui-option` classes) and calls `useController(attachMenu, options)`. The controller owns ARIA, keys and focus. React owns the markup. This is the "minimum" shape you described.

### Standalone cost of each baseline controller

| Controller | Minified | Gzipped |
| --- | --- | --- |
| combobox | 8.7 KB | 3.5 KB |
| menu | 7.4 KB | 3.1 KB |
| tooltip | 5.5 KB | 2.4 KB |
| tree | 5.1 KB | 2.0 KB |
| popover | 5.0 KB | 2.2 KB |
| tabs | 4.0 KB | 1.8 KB |
| dialog | 3.2 KB | 1.5 KB |
| toast | 1.5 KB | 0.8 KB |
| **all eight together** | **23 KB** | **7.6 KB** |

## 3. Coverage

Of the 55 families in the component kit, roughly 20 had a counterpart in the baseline (judgement, by name).

- **Native control plus CSS (about 15):** button, text field, number field, checkbox, radio group, switch, slider (single thumb), select, link, breadcrumbs, progress, avatar, badge, alert, empty states, plus layout (Stack, Grid, Card, Table, Typography).
- **Controller plus React (7):** menu, popover, tabs, tooltip, combobox, tree, toast; dialog and drawer through `Dialog`.
- **Extras with limits:** date and time pickers, a data table, a tree view, a transfer list.
- **Not covered at all:** calendar and range calendar, date and time fields, colour area, wheel and slider, tag group, toolbar, grid list, virtualiser, drag and drop, autocomplete, token field, file trigger, interactive table.

The baseline said so plainly: "Multiselect, multithumb sliders, menubars and rich formatting are unavailable rather than silently approximated." It also said its cross-browser tests were deferred. So the small size was bought with less behaviour and less proof. The 55-family work is the opposite trade.

## 4. How well it fits the CSS system

The CSS pattern at baseline:

- A fixed layer order in `theme.css`: `ui.reset, ui.tokens, ui.base, ui.components, ui.utilities, app, themes, ui.preferences`. Product CSS goes in `@layer app`; themes override it.
- 122 `ui-*` classes. Low specificity, with `:where()` used 291 times.
- Variants and tones through `data-variant` (20 uses) and `data-tone` (12). State through `aria-*`, `role`, `data-highlighted`, `data-selected`, `data-active`, `data-orientation`.
- Tokens as `--ui-*` custom properties.

This fits React and native elements well. Five classes are used by components but have no rule: `ui-box`, `ui-data-table`, `ui-dialog-status`, `ui-tree-node` and `ui-line-chart-uplot`. They are small gaps. Twelve classes in the CSS have no React user; they are for host-authored markup.

## 5. What changed since

| Part | Change since baseline |
| --- | --- |
| `src/styles` | none |
| `src/native` | none |
| `src/react` | 138 lines added and 92 removed across 9 files, only to keep compiling |
| `src/behaviours` | the eight controllers were replaced by the new families of the same names |
| `src/elements` | rewritten on a new base class; 54 elements now |
| New families | 47 more behaviours, with no CSS |

Two consequences:

1. **Hooks no longer meet.** The new families expose 15 state tokens through `data-ui-state` (disabled, selected, expanded, highlighted and so on), a few `data-ui-*` extensions and some owned custom properties. They write no classes. The old CSS looks for classes. The `keel-styling` skill now says themes should style the new families through those tokens, but no such theme exists.
2. **The old React components got heavier.** `Menu`, `Combobox`, `Tree`, `Popover`, `Tabs`, `Tooltip`, `Dialog` and `ToastViewport` still work, but each now attaches a new, much larger controller.

| Same names | Baseline | Now (sum of standalone bundles) |
| --- | --- | --- |
| combobox | 8.7 KB min, 3.5 KB gz | 274 KB min, 78 KB gz |
| menu | 7.4 / 3.1 | 109 / 34 |
| tree | 5.1 / 2.0 | 173 / 48 |
| tabs | 4.0 / 1.8 | 45 / 14 |
| tooltip | 5.5 / 2.4 | 56 / 17 |
| popover | 5.0 / 2.2 | 37 / 12 |
| dialog | 3.2 / 1.5 | 30 / 10 |
| toast | 1.5 / 0.8 | 27 / 9 |
| all eight | 23 / 7.6 | 454 / 131 |

The "now" numbers add up separate bundles, so they count shared code several times; the gap is still large after that is taken into account.

## 6. What a minimal path could look like

A judgement on all 55 families, by what the platform gives for free:

- **Native HTML and CSS only, 27 families:** button, link, text field, search field, number field, checkbox, checkbox group, radio group, switch, slider, meter, progress bar, separator, group, form, file trigger, disclosure, disclosure group, breadcrumbs, colour swatch, select, modal, sheet, toggle button group (as styled radios or checkboxes), and basic native date, time and colour fields. The limits: native date, time and colour inputs have little control over locale and appearance.
- **Small JavaScript, 12 families:** toggle button, tabs, menu, popover, tooltip, toast, tree, toolbar, combobox, listbox, preview trigger, tag group. These are the baseline's eight controllers plus a few more of similar size.
- **Genuinely complex, 16 families:** interactive table, grid list, virtualiser, drag and drop, token field, custom calendars and date pickers, colour area, wheel, slider, picker and swatch picker, navigation tree, full autocomplete. Build these only when an app needs them.

### Options

- **A. Baseline as the default, new work kept as an opt-in package (my recommendation).** Make `main`'s CSS, native layer and eight small controllers the default. Keep the 55-family work, verified and tested, on its branch or in a separate, unpublished package. Pull a family across only when an app needs it, ideally with its CSS written alongside. It costs little, and the apps lose nothing. It leaves the baseline's thinner behaviour and proof, which you can fix per component.
- **B. Keep everything as it is and write CSS for the 55 families.** It gives the fullest result and by far the largest bundle and CSS effort. It also leaves the old and new CSS patterns side by side.
- **C. Rewrite the new families React-first and minimal.** This keeps the tested behaviour but drops custom elements and the framework-independent layer. It is a large piece of work, and I would only start it after A has shown which components the apps actually need.

Whichever you choose, the five unstyled classes and the question "which tier-1 families lack CSS today" (meter and separator, for example) need small CSS fixes.

Your Keelkit release plan in `tmp/` waits for the component work to merge. The direction you pick changes what that release contains.

## 7. How this was measured, and the limits

- Sizes come from Vite production builds, minified, with each bundle's dependencies. Gzip is level 9. Source sizes are `wc -c` of the files, excluding specs.
- Coverage by name is my own mapping and is rough.
- Class coverage compares `.ui-*` selectors in the CSS with `ui-*` strings in the TypeScript. Two names it flagged (`ui-menu`, `ui-combobox`) are tag names, not classes.
- I did **not** run the baseline in a browser, audit its accessibility, or render the notes app with it. I did not check how well the baseline controllers match React Aria; the README says only that cross-browser tests were deferred.
- Baseline checkout: `.worktrees/baseline` (detached at `a2a17ab`). It can be removed whenever you like.
