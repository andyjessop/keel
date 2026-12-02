# ToggleButtonGroup

`<ui-toggle-button-group>` groups native toggle buttons and keeps one selected set. It is a light-DOM
enhancement: the host owns the items, and the group owns selection, roving focus and the group's ARIA.

## Markup

```html
<ui-toggle-button-group aria-label="Text alignment" selection-mode="single">
  <button type="button" data-ui-part="toggle" data-ui-key="left">Left</button>
  <button type="button" data-ui-part="toggle" data-ui-key="right">Right</button>
</ui-toggle-button-group>
<script type="module">import '@keel/design-system/elements/toggle-button-group';</script>
```

Each item is a native `<button data-ui-part="toggle">` with a stable `data-ui-key`. The brief's markup used
`data-ui-value`; that is accepted as an alias when `data-ui-key` is absent (decision D-052). Items may sit inside
plain wrappers but not inside another `ui-*` element, which is a nested boundary.

## Options

`selectedKeys` and `defaultSelectedKeys` are iterables of string keys, properties only. `selectionMode` is
`single` (default, at most one key) or `multiple`. `disallowEmptySelection` (default false), `orientation`
(`horizontal` by default) and `disabled` (default false) are attributes or properties. Attributes use presence for
booleans, so `disabled="false"` still disables.

`update()` (or the element's `options` property) replaces the complete snapshot. Omitted fields on the element fall
back to their attributes, then their defaults. Controlled selection cannot become uncontrolled; a single-mode group
cannot hold two keys. Both raise `TypeError`.

## Events

| Event | Target | Cancelable | Detail |
| --- | --- | --- | --- |
| `ui-value-request` | the group | yes | `{value, reason: 'press', originalEvent}`, `value` in collection order |
| `ui-value-change` | the group | no | `{value, reason: 'press'}`, uncontrolled and accepted only |
| `ui-press` | the item | no | the toggle's press detail (phases start, change, up, end) |

A request is raised only when the activation would change the set. An activation that leaves the set as it is
raises nothing, following the listbox precedent (difference G-7).

## Keyboard

Exactly one enabled item is the tab stop (`tabindex="0"`): the last focused item, else the first selected, else the
first enabled. Arrow keys follow orientation and direction (`dir`) over the group's own items, skipping disabled
ones. Home and End move to the first and last enabled item. Page keys are not handled. Arrows do not wrap and do not
change the selection. Tab leaves the group from the tab stop, and keyboard re-entry lands on it.

## Roles

Single mode: the group is `role="radiogroup"` and each item is `role="radio"` with `aria-checked`. Multiple mode: the
group is `role="toolbar"` (or `group` inside an ancestor toolbar, where the group defers its keyboard model to that
toolbar) and each item is a button with `aria-pressed`. The group writes `aria-orientation` and `aria-disabled`.

## Differences from React Aria

See the report for the full list. The notable ones: the tab stop is a roving `tabindex` (the source keeps every item
tabbable, SD-1); Home and End are handled (SD-2); single-mode arrows move focus without checking, as the source does
(P-16); a request is not raised for an unchanged set (P-2); the value is an array in collection order (P-3).
