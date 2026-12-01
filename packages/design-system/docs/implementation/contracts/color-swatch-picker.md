# ColorSwatchPicker implementation contract

Status: revision 0, written by the `color-swatch-picker` worker for orchestrator review. It is not frozen. Items marked **DECISION** are Keel choices the orchestrator should record. Items marked **SOURCE DIFFERENCE** are places where Keel does something the pinned source does not.

## 1. Identity

- Family `color-swatch-picker`, public name ColorSwatchPicker, tag `ui-color-swatch-picker`, test port 43211.
- Owned parts: `ColorSwatchPicker` (the root) and `ColorSwatchPickerItem` (`data-ui-part="item"`).
- Implementation level 4 (composite). The picker is the root of a listbox (`attachListBox`) and owns only the colour rules on top of it.
- Closest integrated family: `select`. Like select, it puts a single-value channel over a listbox whose own selection is always controlled by the family (`onSelectionChange` returns `false`, then the family calls `listbox.update`). Its keyboard, typeahead and grid rules come from `listbox` (contract revision 1, freeze A-1 to A-15).
- Dependencies: `listbox` (`attachListBox`), `color-swatch` (the colour model in `src/internal/color.ts`, and `ui-color-swatch` for the nested swatch).
- Pinned source: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Files read in full: `react-aria-components/src/ColorSwatchPicker.tsx` (168 lines), `react-stately/src/color/useColorPickerState.ts`, `react-stately/src/color/useColor.ts`, `react-stately/src/utils/useControlledState.ts`, and the English string `react-aria-components/intl/en-US.json`. The colour-model source was read through the color-swatch contract, which was not changed.

## 2. Anatomy

Plain HTML and plain JavaScript. The root is the listbox root. Each item carries its colour in `data-color`. The controller writes the identity.

```html
<ui-color-swatch-picker aria-label="Brand colour" layout="grid" value="#336699">
  <div data-ui-part="item" data-color="#336699"></div>
  <div data-ui-part="item" data-color="#cc8844" aria-label="Orange"></div>
</ui-color-swatch-picker>
```

Direct attachment: `attachColorSwatchPicker(root, options)` from `/build/behaviours/color-swatch-picker.js`. The element is `/build/elements/color-swatch-picker.js`.

An item may contain a `ui-color-swatch` (nested instance). The picker gives it a `color` attribute equal to the item's `data-color`, if it has none (decision D-6). The host renders no swatch otherwise.

## 3. Decisions

- **D-1 Default colour.** No value and no `defaultValue` gives `#000000`. Source: `useColorPickerState.ts` line 18 (`props.defaultValue || '#000000'`).
- **D-2 Identity.** Identity is `colorIdentity(color)`, the normalised 8-bit `#RRGGBBAA` string, which the listbox uses as the item key. Source: `ColorSwatchPicker.tsx` line 139 (`color.toString('hexa')`). `#336699` and `#336699ff` are one item. `#33669980` is a different one (brief: alpha takes part in identity).
- **D-3 Duplicates.** Two items with the same identity are rejected at attach and refresh with `ColorSwatchPickerError`. The attachment stays unready. Source: duplicates collide silently in the `colorMap` (`ColorSwatchPicker.tsx` lines 72, 140-141). The brief requires rejection (brief, "identity policy").
- **D-4 Invalid values.** An unparseable `value` or `defaultValue` throws `ColorError`. `null` throws `ColorSwatchPickerError`. Source: `useColor.ts` lines 19-24 turn an invalid string into `undefined`, which `useControlledState` reads as uncontrolled. **SOURCE DIFFERENCE**: Keel makes an invalid value visible, as the shared rules require.
- **D-5 Controlled mode.** Controlled when `value !== undefined`, fixed for the attachment. `update()` that switches mode throws and changes nothing. Source: `useControlledState.ts` lines 41-42 (ownership decided by `value !== undefined`).
- **D-6 Item colour and nested swatch.** Item colour comes from `data-color`. The controller writes `data-ui-key` (identity), `data-ui-text` and, when the host gave no name, `aria-label`. A nested `ui-color-swatch` without a `color` attribute receives the item's `data-color`. **DECISION**: this keeps one source of colour. The brief markup supplies the swatch display; the picker does not create one.
- **D-7 Item text and name.** `data-ui-text` is `color.getColorName(locale)`, the source's `textValue` (`ColorSwatchPicker.tsx` line 160). `aria-label` is `getAccessibleColorName`, which gives `transparent` for alpha 0 and otherwise the colour name. The source gets the item's name from its child ColorSwatch, so this matches its accessible name (`ColorSwatch.tsx`, `useColorSwatch`).
- **D-8 Root name.** With no `aria-label` and no `aria-labelledby`, the root gets `aria-label="Color swatches"`. Source: `ColorSwatchPicker.tsx` lines 81-84 with `intl/en-US.json` key `colorSwatchPicker`.
- **D-9 Selection path.** The listbox is always controlled: `selectedKeys` is the identity of the accepted colour, `disallowEmptySelection: true`, `selectionMode: 'single'`, `selectionBehavior: 'toggle'`. Its `onSelectionChange` returns `false` and sends REQUEST to the picker machine. Source: `ColorSwatchPicker.tsx` lines 86-94 (single selection, empty selection disallowed) and `useControlledState` (lines 66-77). Keel's form is the select pattern.
- **D-10 Stale keys.** A REQUEST for a key that is no longer an item is ignored. Source: `useColorPickerState.ts` line 24 (`if (color != null)`).
- **D-11 Already accepted.** Choosing the accepted colour again sends no request. Source: `useControlledState.ts` line 66 would report a new `Color` instance, so the source may call `onChange` again. Not executed (section 8).
- **D-12 Escape.** The listbox's default `escapeKeyBehavior` is kept (source default). The clear is refused by `disallowEmptySelection`, so the colour stays (case 002).
- **D-13 Accepted colour with no item.** The accepted colour is kept when its item is removed, or when no item matches it at attach. Nothing is selected and no fallback colour is chosen. Source: `selectedKeys={[state.color hexa]}` (line 87) with no fallback. Focus follows the listbox's native removal (not asserted, section 8).
- **D-14 Events.** `ui-value-request` (cancelable, before an accepted change, detail `{value: Color, reason, originalEvent?}`) and `ui-value-change` (after an accepted change in uncontrolled mode, detail `{value: Color, reason}`). Both are already registered (`events.ts`, decision D-014). Source: `onChange` on the picker. **DECISION**: `ui-value-change` is not sent for controlled accepts (the host applies the value) nor for `update()`.
- **D-15 Refresh.** Items are rescanned on `refresh()`. The colour map is rebuilt from the DOM each time, so a stale registration cannot select a replacement.
- **D-16 Hover.** `shouldFocusOnHover` keeps the listbox default. The source does not set it.

## 4. API mapping

| Source member | Keel | Notes |
| --- | --- | --- |
| `value` (`string \| Color`) | option `value`; attribute `value` (string) | controlled when present |
| `defaultValue` | option `defaultValue`; attribute `default-value` | `#000000` when absent |
| `onChange(Color)` | `onValueRequest` (cancellable) and `onValueChange` | events `ui-value-request`, `ui-value-change` |
| `layout` `grid` / `stack` | option `layout`; attribute `layout` | passed to the listbox |
| `aria-label`, `aria-labelledby` | native attributes on the root | default name D-8 |
| `ColorSwatchPickerItem.color` | item attribute `data-color` | D-6 |
| `ColorSwatchPickerItem.isDisabled` | native `aria-disabled="true"` on the item | listbox policy |
| `ColorSwatchPickerItem.id`, `textValue` | owned `data-ui-key`, `data-ui-text` | D-2, D-7 |
| `className`, `style`, `render`, `children` as function | none | framework-only (React) |
| `ColorSwatchPickerContext`, `ColorMapContext` | none | framework-only |
| `ColorSwatchPickerRenderProps` | none | framework-only |
| `GlobalDOMAttributes`, `HoverEvents`, `PressEvents` | native listeners | not consumed |
| no `name`, `form`, `isRequired`, `isInvalid` | none | the source's `ValueBase` has none |

## 5. State machine

`colourMachine` (`src/behaviours/color-swatch-picker/machine.ts`), one owner per attachment, `createOwner`. States `detached`, `settled`, `requesting`.

| From | Event | To | Effects |
| --- | --- | --- | --- |
| detached | START | settled | sync |
| settled | REQUEST, known and different | requesting | ask |
| settled | REQUEST, unknown key or same colour | settled (ignored) | none |
| settled | HOST (controlled) | settled | sync |
| settled | HOST (uncontrolled) | settled (rejected) | none |
| settled | ITEMS | settled | sync |
| settled | STOP | detached | none |
| requesting | ANSWER accepted, uncontrolled | settled | sync, notify |
| requesting | ANSWER accepted, controlled | settled | sync |
| requesting | ANSWER refused | settled | sync |
| requesting | HOST | settled | sync |
| requesting | ITEMS | requesting | sync |
| requesting | STOP | detached | none |

`ask` calls the host's `onValueRequest` synchronously and sends ANSWER with its verdict. A host update made inside that call arrives first and drops the pending request, so the late ANSWER is ignored. The listbox's `onSelectionChange` sends REQUEST and returns `false`; the `sync` effect then updates the listbox's selection.

## 6. Ownership

| Target | Attribute or property | Written when | Restored on destroy |
| --- | --- | --- | --- |
| root | `data-ui-root` (`color-swatch-picker`, written last) | attach | conditionally |
| root | `aria-label="Color swatches"` | no name supplied | conditionally |
| root | listbox's own attributes (`role`, `data-ui-layout`, `aria-*` of items) | listbox attach and refresh | by the listbox lifetime |
| each item | `data-ui-key` (identity) | attach and refresh | conditionally |
| each item | `data-ui-text` (colour name) | attach and refresh | conditionally |
| each item | `aria-label` (accessible name) | no name supplied | conditionally |
| nested `ui-color-swatch` | `color` | no `color` attribute | conditionally |

No style is written. The style boundary check in the spec uses an empty `styleOwnership` list.

## 7. Acceptance matrix

Spec `tests/browser/color-swatch-picker.spec.js`. Total **31 cases**. Each title begins with its requirement ID.

| Requirement | Cases | Behaviour proved |
| --- | --- | --- |
| 001 | 6 | grid row and column moves (measured by position), stack moves, disabled skip, pointer press, typeahead |
| 002 | 2 | selected item stays selected on press and Escape; no request |
| 003 | 4 | hex duplicates rejected, rgb/hex duplicate rejected, alpha distinct, unsupported item rejected |
| 004 | 1 | external value change selects and keeps the focused item |
| 005 | 3 | removed selected item, unmatched value, item inserted later |
| 006 | 2 | root name, item names from the colour model, host label kept, decorative nested swatch |
| 007 | 3 | refusal, reorder, replacement element |
| 008 | 2 | markup-only readiness and semantics, options on a detached element |
| 009 | 3 | complete snapshot drops a stale explicit layout, one action, options update emits nothing |
| 010 | 1 | controlled channel: refused, then accepted, then host value |
| 011 | 1 | disconnect while held, reconnect keeps the colour |
| 012 | 2 | two instances, nested swatch restoration |
| 013 | 1 | repeated attach and detach in two orders return to the baseline |

Engines: Chromium, Firefox and WebKit, one worker each. Every case passed in all three.

## 8. Source differences and evidence gaps

Source differences: D-3 (duplicates rejected), D-4 (invalid values not uncontrolled), D-6 (nested swatch colour and item colour from `data-color`), D-14 (event names and the no-event-for-controlled rule).

Evidence gaps (not verified, stated plainly):
- The pinned React Aria source was read, not executed. Whether the source calls `onChange` for a re-chosen colour (D-11) is unmeasured.
- Focus after removing the focused item (D-13) is not asserted. The listbox's own behaviour applies.
- The true property-before-upgrade path (properties set on an element before its definition) is not exercised, because the spec registers the element at load. Case 008 covers assignment on a detached, already upgraded element. The base path is shared with listbox and color-swatch.
- Typeahead is tested for one letter per fixture, not for repeated typing.
- Grid geometry uses inline items in a table cell, as the listbox spec does. Its row and column rules are the listbox's.
- Not verified: the orchestrator's shared suite gates (`check:registration`, `check:suite`), the package `exports` entries, and a deployed or React-adapter run.

## Orchestrator review (revision 1)

- Accepted: D-3 (duplicate normalised colours rejected, brief policy), D-4 (invalid values and `null` are refused with a TypeError, consistent with Keel's option validation and D-038; the source's types admit no `null`), D-6, D-11, D-13 and D-14 as recorded.
