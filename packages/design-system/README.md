# @keel/design-system

CSS-first UI library for Keel apps. Native HTML covers ordinary controls; small TypeScript controllers implement menus, tabs, tooltips, comboboxes, native overlays and notifications. React attaches those controllers directly. Optional light-DOM custom elements use the same behaviours.

This package is internal to the monorepo. Dependencies are hoisted at the workspace root.

## Imports

```tsx
import { Theme, Button, TextField } from '@keel/design-system';
import { Menu } from '@keel/design-system/react/menu';
import { Combobox } from '@keel/design-system/react/combobox';
import { Tree, TreeItem } from '@keel/design-system/react/tree';
```

The root entry includes all component CSS and the theme. Selective imports can load styles explicitly:

```ts
import '@keel/design-system/theme.css';
import '@keel/design-system/components.css';
import { attachMenu } from '@keel/design-system/behaviours/menu';
import '@keel/design-system/elements/menu';
```

`/styles.css` includes theme and component styles. `/advanced` retains the narrow menu, combobox, tabs, tooltip and toast APIs. `/extra` contains optional application compositions with documented limits. Do not deep-import `src/`.

## Theme and native controls

`theme.css` supplies the high-contrast application foundation: near-black and white working surfaces, distinct navigation, blue actions, compact controls and restrained status colours. Dark is the default; light, dark and auto scopes have coordinated neutral palettes. Inter is preferred when supplied by the host, with native system fonts as fallbacks and no mandatory download. See the [theme contract](docs/theme.md) for the palette and application rationale. `Theme` is a scoped div, not a JavaScript provider. Equivalent HTML uses `data-ui-theme="light|dark|auto"`, `data-ui-density="compact|comfortable|spacious"`, and `data-ui-scope`. Component overrides stay unset until consumed, with CSS fallbacks. Top-layer surfaces remain descendants of their local theme.

The optional interface-standard pack is shared across client apps:

```ts
import '@keel/design-system/theme.css';
import '@keel/design-system/themes/default.css';
// <html data-app-theme="default" data-ui-theme="dark">
```

It encodes the Country editorial identity: sage-green signal, warm paper surfaces, serif editorial type, modest radii, parchment cards and compact table registers. Host-only visual packs still live in the host application.

Native inputs, select, number, checkbox, radio, switch, single-range slider and whole-step rating retain browser semantics and form submission. Buttons default to `type="button"`; opt into submit/reset. Typography, layout, cards, lists, tables and navigation remain semantic markup. Application code owns data, URLs, workflow and deletion actions.

## Standalone state panels

`Empty` owns its surface, border, spacing, icon, heading, description and optional action. Empty, unavailable and error compositions built from it must stand alone: do not wrap them in another card, bordered panel or table container. Borderless layout wrappers and section headers are fine. Include the subject in the state heading rather than retaining an outer card just to label it.

When content loads asynchronously, render its card or table container only in the content branch; the state panel replaces that entire surface. Use the same structure for each state, with wording, icons and colour distinguishing their meaning. Unavailable states use a muted grey surface; retain readable text and usable actions rather than disabling the whole panel.

## State and behaviour

```tsx
<Menu label="Actions"
  items={[{id:'rename',label:'Rename'},{id:'archive',label:'Archive',disabled:true}]}
  onAction={id => runAction(id)} />

<Combobox label="Country" name="country"
  value={country} inputValue={query} options={filteredCountries}
  onValueChange={({value,label}) => {setCountry(value);setQuery(label);}}
  onInputValueChange={({value}) => setQuery(value)} />
```

Combobox options are `{value:string,label:string,disabled?:boolean}`. The application filters them. Controlled selection changes only when the host supplies a new value; input text is independently controlled. Uncontrolled fields use defaults. Tabs default to manual activation. Dialog/popover visibility belongs to the browser: use `defaultOpen`, `onOpenChange` and imperative `show()`/`hide()`, not controlled `open`. Pass the invoking element to dialog `show(event.currentTarget)` for Safari pointer-focus restoration.

Controllers require connected, complete markup and return `update(options)`, `refresh()` and idempotent `destroy()`. Direct consumers destroy before removing roots. React handles lifecycle automatically, including Strict Mode. `Tree` provides controlled expansion and selection requests, roving keyboard focus and stylable light-DOM rows. Element entries are browser-only, explicitly register one tag, wait for children, and clean up on disconnect. React and behaviour entries have no top-level DOM access or registration.

`createToastStore()` creates an isolated notification store. Render it through `ToastViewport`, or render an element store's snapshots in host code. Ordinary messages default to five seconds; errors/actions persist. Hover, focus and hidden documents pause remaining time. The store owner calls `destroy()`.

See [contracts](docs/contracts.md) for exact parts, attributes, options, callbacks, element events and unsupported behaviour. Multiselect, multithumb sliders, menubars and rich formatting are unavailable rather than silently approximated.

## Component families

The package also exports 55 framework-independent component families, ported from React Aria's behaviour at a pinned commit. They are a different kind of thing from the React components above. A family renders nothing. It attaches to markup the host has already written, reads the attributes and children it needs, and then manages the state, focus, ARIA and positioning that it owns. Its logic is a flat state machine: a fixed list of states and events, where each event either moves the machine to a new state or is ignored. React, React Aria and Redux are not in a family's tested graph, so a family depends on no UI framework. React code can use one by attaching it in an effect and destroying it on cleanup.

Each family has two entry points. The behaviour controller at `@keel/design-system/behaviours/<family>` exports an `attach<Family>(root, options)` function. It takes a connected root that is already complete and returns a handle with `update(options)`, `refresh()` and an idempotent `destroy()`. Destroy the handle before removing the root:

```ts
import { attachMeter } from '@keel/design-system/behaviours/meter';

const meter = attachMeter(root, { value: 35 });
// ...later, before root is removed
meter.destroy();
```

The optional element at `@keel/design-system/elements/<family>` is a browser-only side-effect import. Loading it registers one `ui-<family>` custom element, and loading it again does nothing. Attempting to register a different implementation for the same tag throws, so use one installed copy of the package per document. The element is light DOM, and its `.options` property takes the same options as the controller. Its callbacks are replaced by DOM events. Most families have an element. The separator family does not, because a separator is already a plain `<hr>` or a `role="separator"` element. The modal family is the one whose subpath differs from its name: its controller and element are at `dialog`.

A family owns only the attributes and parts its contract lists. It writes state in three ways. It sets `data-ui-state` tokens from the list in `src/internal/state.ts`, such as `disabled`, `open` and `selected`. It sets the registered `data-ui-*` extensions in the same file, for things that only some families have. And it sets a few custom properties that it owns, such as `--ui-meter-percentage`. Apart from those owned properties, families write no colour, type, spacing or animation, so the theme and product CSS style them. Where a family must expose a colour, as a colour area does for its thumb, it does so through an owned property for the stylesheet to read. Events use the names registered in `src/internal/events.ts`. A cancelable request, such as `ui-value-request`, lets the host refuse a change, and a notice, such as `ui-value-change`, reports a change that has already been accepted. Using the same names everywhere means two families never describe the same capability differently.

The documentation for each family is in `docs/components/<family>.md`, which covers its markup, options, events, state for styling and what it does not do. The contracts and the record of decisions are in `docs/implementation/`, and `docs/implementation/status.json` records each family's state. Read the consumer doc before relying on a family, because some families are partly built and their docs say what is missing.

The browser specs for the families live in `tests/browser/`, one per family, and run in Chromium, Firefox and WebKit. From `packages/design-system`, `npm run test:browser` runs the full gate in order. It builds the browser bundle, then checks that each element can be side-effect imported into a production bundle without pulling in React, Redux or a stylesheet. Next it runs each spec one engine at a time. Last, it checks the suite itself: that no spec is skipped, flaky or failing, and that every requirement of an integrated family has a passing case in each browser. The report is written to `test-results/browser/requirements-report.json`.

## Result charts

`LineChart` and `BarChart` from `@keel/design-system/react/line-chart` use the same uPlot host, palette and live legend. `BarChart` accepts categorical `data: { label, value }[]` and a `categoryLabel`; its value scale includes zero. Both expose an expandable semantic data table. Use `formatYTick` for compact axis labels while keeping `formatY` precise for the legend and data table. Bar width may be adjusted with `--ui-bar-chart-width` (fraction of category spacing, default 0.6) and `--ui-bar-chart-max-size` (default 3rem); no application data belongs in these properties.

## Verification

```sh
npm run lint --workspace=@keel/design-system
npm run typecheck --workspace=@keel/design-system
npm run test:browser --workspace=@keel/design-system
```

`npm run test` runs the typecheck and then the same browser gate. The browser gate runs the component family specs in Chromium, Firefox and WebKit, as described under "Component families". It needs a real browser install, so it is slower than the other two commands.
