# @keel/ds

The default theme follows the component metrics and palette in Mantine 9.8.3. Small text uses higher-contrast shades where needed, and touch controls retain Keel’s 44px minimum targets. The catalogue headings use Outfit. The component library uses the system font stack.

Both CSS entries use the same `ui.tokens` and `ui.components` layers. Override `--ui-*` properties in the `app` layer. Set `data-ui-scope` on a local palette boundary so derived colours resolve there. The named Macchiato theme is still available separately.

The Service Desk uses Tide. To use it in another app, import `@keel/ds/themes/tide.css` after `@keel/ds/styles.css` and set `data-app-theme="tide"` on the document’s `<html>` element. Use `data-ui-theme="light"`, `"dark"` or `"auto"` to select the colour scheme independently. Tide uses Outfit when the app supplies it and otherwise uses the system sans serif.

## Choosing a layer

**1. Native HTML and CSS.** Import `@keel/ds/native.css` for the theme tokens and styles for native elements, forms, layout, display and disclosure. A plain HTML page can use these styles with JavaScript disabled. Use `@keel/ds/styles.css` for the complete stylesheet, including the interactive components and plots.

```html
<button class="ui-button" type="submit" data-variant="solid" data-tone="accent">Save</button>
<details class="ui-accordion">
  <summary>Delivery preferences</summary>
  <div class="ui-accordion-content">Email me a weekly digest.</div>
</details>
```

**2. Presentation components.** Import each component directly, for example `@keel/ds/rating`. Presentation components render from props and can request a change via a callback. They have no private interaction state. For example, `Rating` can use native radios with `defaultValue`, and `Stepper` renders the current step supplied by its parent. A generated label ID or a ref that sets a checkbox’s native mixed property does not create another owner of its value.

```tsx
import '@keel/ds/styles.css';
import { Card } from '@keel/ds/card';
import { Rating } from '@keel/ds/rating';
import { Stack } from '@keel/ds/stack';

<Card>
  <Stack>
    <Rating label="Your rating" name="rating" defaultValue={3} />
  </Stack>
</Card>
```

**3. Interactive components.** Use an individual component entry for widgets such as `Tabs`, `Tree` and `Combobox`. A reducer can store ordinary data. When an earlier event changes what a later event is allowed to do, the owner needs explicit states and transition rules. Apply the [contributor decision procedure](../../docs/ds/contributing.md#when-does-a-component-need-a-state-machine) and record the result in the [decision register](../../docs/audits/state-conflicts/decisions.md). Keep reducers pure. Perform focus, clipboard writes, measurements and timer scheduling outside the reducer. Derive visual and accessibility attributes from the same state. Keep externally controlled props authoritative when calling back to the parent.

Migrate imports from the former root, presentation and extra barrels to the component paths shown on each catalogue page. For example, import `BarChart` from `@keel/ds/bar-chart` for the canvas renderer or `@keel/ds/table-bar-chart` for the semantic table. Use `@keel/ds/sparkline` for the SVG chart. Types are available from the module that defines them. Stylesheets are still imported once by the application.

Use `useToasts()` and `<ToastViewport notifications={notifications} />` in React. The existing `createToastStore()` API supports imperative callers outside React and shares the same queue reducer.

## Compositions

The catalogue’s **Compositions** group shows components that combine presentation and interactive primitives. Import them from their own entries, such as `@keel/ds/stat-card`, `@keel/ds/selectable-card` and `@keel/ds/remote-picker`.

- `SelectableCard` uses a native checkbox or radio. Give related radios the same `name`, and place cards in `SelectableCardGroup` for a visible group label. The card content describes one choice.
- `FilterToolbar` is a form. `SelectionToolbar` is a stable surface for the selection count and actions. Its owner supplies the actions and decides when each is available.
- `ColumnsChooser` calls back with visible column IDs in the supplied column order. Required columns remain visible. `PreferencesCard` similarly sends changes to the owner.
- `MoneyField` submits separate amount and currency fields. `SliderField` submits one value and preserves an invalid numeric draft while the slider shows the last valid value.
- `StatsPanel` accepts its loading or error status from the caller and can retain the same children while a refresh is pending. `RemotePicker` accepts authoritative lookup results and reports query changes. The request owner can ignore superseded results, retry errors and supply a controlled query for multiple choices.

## Running and checking

From the Keel root, `npm run dev -w @keel/ds-catalogue` serves the component catalogue and `npm run build -w @keel/ds-catalogue` type-checks and bundles it. The browser tests need the Playwright engines (`npx playwright install chromium firefox webkit`). `npm test -w @keel/ds` runs the component specs once in Chromium, and `npm test -w @keel/ds-catalogue` runs the catalogue workflows. `npm run check:layers` and `npm run check:state-machines` at the root run the source checks, and `npm run check` runs everything.

See the [component audit](../../docs/ds/component-audit.md) for the ownership, event inventory and verification.

## Control states and styling hooks

Application state belongs to the owner of the operation. For example, a save form moves from editing to saving, then to saved or failed. Pass the saving state to `Button loading`. The button keeps its children and accessible name, disables native activation and draws the indicator over the original content. Guard submission in the form’s state machine as well. A programmatic submit can bypass the button. The catalogue’s **Button → Save and recover** example implements this flow with a reducer and a simulated response.

| Component | Public controls and hooks |
| --- | --- |
| Button and IconButton | `controlSize` (small, medium, large), `controlRadius` (small, medium, round), `loading`, `tone`, `variant`. CSS can target `[data-loading]`, `[data-ui-size]`, `[data-ui-radius]`, `:disabled`, `:focus-visible` and `[aria-pressed=true]`. The spinner honours reduced motion. ButtonGroup also accepts `orientation="vertical"`. |
| Input, NativeSelect, Textarea and TextField | Use `leadingSection`, `trailingSection`, `loading`, `variant` (default, filled, unstyled), `controlSize` and `controlRadius`. The shell exposes `[data-ui-part=leading]` and `[data-ui-part=trailing]`. Set `--ui-input-section-width` on the enclosing field for wider content. The loading indicator replaces the trailing section until the lookup finishes. |
| Field and TextField | `required` marks the label and reaches the native control. `hint`, `error` and `success` produce associated descriptions. An internal error takes precedence over success. TextField merges external help IDs and preserves externally supplied invalid state. Choices expose native checked, mixed, disabled and invalid states through CSS. |
| Checkbox, Radio, Switch and Rating | Pass `controlSize` for the visual control. Use labelled controls to retain the larger coarse-pointer target. Rating and Tabs accept root `className` and `style`. |
| Combobox | Enable `searchable` for click-to-open and set `filterOptions={false}` when the host supplies matches. The lookup owner should associate responses with their originating query and ignore superseded results. While `loading` is active, choices and retry are unavailable. Enter in an open popup attempts the highlighted choice and consumes the key even when the owner declines. The current committed ID is still available for an explicit form submission. An uncommitted query survives external selection changes during editing. On blur the committed label returns. |
| MultiSelect | Supply string IDs via `defaultValue` or `value` with `onValueChange`. The labelled pill group shows committed choices. The combobox searches remaining options by default, or accepts the supplied matches with `filterOptions={false}`. Repeated hidden inputs submit one ID each under `name`. Backspace in an empty query removes the last removable pill. Disabled choices stay selected when clearing. A disabled field contributes no form values. |
| ConfirmDialog | Return the operation's promise from `onConfirm` to lock confirmation until it settles. A rejection re-enables confirmation and returns focus to the button while the dialog is open. Supply `statusMessage` for custom feedback and `onConfirmError` to receive the error. `confirmPending` also supports externally managed pending state. |
| Badge, Skeleton and Table | Badge has filled, light and dot variants. Skeleton can wrap real children using `visible`. The hidden content remains mounted and inert. Table and DataTable accept `stickyHeader` and `--ui-table-sticky-offset`. DataTable accepts `emptyContent` and a `loadState` with status ready, loading or error. Loading and error accept custom content, including a retry action. The root exposes ready, loading, error or empty via `data-status`. |
| Overlays | Popover, Menu, Combobox and Tooltip accept parent-owned `open` with `onOpenChange`. Drawer accepts logical start/end and physical top/bottom edges. FloatingDialog keeps the rest of the page interactive. HoverCard accepts interactive children and opens on hover, keyboard focus or touch. Menu actions accept a group, leading content and trailing content. |

The instance attributes scope visual sizes without changing the enclosing density. Existing theme overrides remain available through `--ui-control-min-size`, `--ui-control-radius`, `--ui-button-min-size`, `--ui-control-invalid` and the semantic tone tokens. The [Mantine comparison](../../docs/ds/mantine-core-audit.md) records the remaining differences.


## Dashboard and form controls

| Component | Behaviour |
| --- | --- |
| Select | Pass `label` and `options` for the styled picker. Pass `multiple` for the searchable multi-select with removable pills. Single selection uses the existing select-only Combobox. Click, Space or Enter opens it. Arrows, Home, End and typeahead move the highlight. Enter, Space or Tab accept it. Escape cancels. The visible label and submitted ID follow the accepted selection. Use `NativeSelect` for the platform picker. Existing `Select` calls with native option children retain their native events and refs. |
| SegmentedControl | Supply a label, name and options. Native radios support arrows, disabled options, submission and reset. Use `defaultValue` for browser-owned selection, or `value` and `onValueChange` for controlled selection. |
| TagsInput | Enter or comma commits a draft. Pasting comma- or newline-separated text commits multiple tags. Whitespace is trimmed and the first spelling wins when tags differ only by case. An empty field accepts Backspace to remove the last tag. Each committed tag is a separate form value under `name`. Return false from `onValueChange` to decline a request. |
| PasswordInput | Accepts TextField props, including autocomplete and password-manager hints. The toggle preserves the input and its value. Use `visible` and `onVisibleChange` for controlled visibility. An accepted reset requests concealment. |
| NumberFormatter | Pass `value`, an optional `locale` and `Intl.NumberFormat` options. Currency, percentage, grouping and precision follow the specified locale. Prefix and suffix are optional strings. |
| Indicator | Wrap content and provide an accessible status label. Omit `count` for a dot. `max` caps the visible count, and `showZero` enables an explicit zero. |
| NavLink | Supply `href` for a destination or nested children for a disclosure. Rows support leading and trailing content. `active` marks the current destination, and `disabled` makes the row non-interactive. |


## Reports and file selection

- `FilterChip` accepts native checkbox or radio props and uses its children as the label. Use a shared name and a labelled fieldset for related options.
- `Highlight` takes `text` and a literal `query`. Matching is case-insensitive, preserves the original spelling, and renders matches as HTML marks.
- `Table` and `DataTable` support `striped` and `columnDividers`. Set `numeric: true` on a DataTable column or `data-numeric` on native header and data cells for end alignment.
- `Grid` continues to auto-fit by default. Supply `columns` (1–12) and a `GridColumn` with a numeric span or a responsive span such as `{base: 3, medium: 2}`. Medium starts at 36rem of grid width and large at 56rem. An omitted size inherits the previous span.
- `FileInput` displays the filenames from the real file input, accepts native constraints such as `multiple`, `required` and `accept`, and submits native File objects. Clearing empties the underlying input and fires a change event. A read-only field displays its current selection and still contributes files to the form.

## Ownership of pending work

A remote picker renders the host’s current results. Let the host attach a fresh request ID to each lookup or retry and publish results or an error only for that ID. Pass loading while results are pending. Set `filterOptions={false}` when the host supplies authoritative matches. For controlled collection fields, accept changes into local state synchronously and persist them separately. Their change callbacks describe the proposed value based on the last accepted props. For NativeSelect, keep the current option in the rendered options or explicitly reconcile the accepted value before submitting the form.

Return the operation’s promise from ConfirmDialog’s `onConfirm` to hold its pending state until settlement. Use `confirmPending` when the host manages pending state. The host still owns any external effect and must tie it to the correct target. CopyButton keeps the current write in flight until it settles. A value change suppresses the old write’s feedback, and the next activation can copy the new value once the button is ready.
