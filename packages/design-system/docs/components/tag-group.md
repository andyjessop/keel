# TagGroup (`ui-tag-group`)

A tag group is a horizontal list of tags with keyboard navigation, optional selection and optional removal. The host owns the tags. The group owns focus and selection, and it asks the host before removing anything.

## Markup

```html
<ui-tag-group selection-mode="multiple" allows-removing>
  <span data-ui-part="label" id="tags-label">Recipients</span>
  <div data-ui-part="list">
    <span data-ui-part="item" data-ui-key="alice">
      Alice
      <button type="button" data-ui-part="remove">Remove</button>
    </span>
    <span data-ui-part="item" data-ui-key="bob" data-ui-disabled>Bob</span>
  </div>
  <span data-ui-part="empty" hidden>No recipients</span>
</ui-tag-group>
```

Every tag needs a unique, non-empty `data-ui-key`. A tag with a link puts a native `<a data-ui-part="link" href="...">` inside it.

## Attributes and options

| Attribute | Option | Default | Meaning |
| --- | --- | --- | --- |
| `selection-mode` | `selectionMode` | `none` | `none`, `single` or `multiple` |
| `selection-behavior` | `selectionBehavior` | `toggle` | `replace` makes a plain click replace the selection |
| `escape-key-behavior` | `escapeKeyBehavior` | `clearSelection` | Escape clears the selection |
| `disallow-empty-selection` | `disallowEmptySelection` | off | Stops the last selected tag being deselected |
| `allows-removing` | `allowsRemoving` | off | Delete, Backspace and remove buttons request removal |

Structured values are options only: `selectedKeys` (controlled), `defaultSelectedKeys`, `disabledKeys`, and `messages`.

## Events

- `ui-value-request` (cancelable): a selection change is requested. `value` is `'all'` or the keys in order.
- `ui-value-change`: an uncontrolled selection change was accepted. `reason` is `remove` when a removal repaired the selection.
- `ui-remove-request` (cancelable): removal is requested for `keys`. Cancelling refuses it. Removing the items from the DOM accepts it, and focus then moves to the surviving tag.
- `ui-navigate-request` (cancelable): a same-origin link was activated. Cancelling stops the browser following it, so the host can navigate itself.

## Using it

Accept a removal by taking the keys out of your data and rendering again:

```js
group.addEventListener('ui-remove-request', (event) => {
  event.preventDefault(); // only when you want to refuse
});
```

Without `preventDefault`, the request is accepted. The tag stays in the DOM until your code removes it, and focus recovers by key at that point.

## Languages

Remove button labels and the keyboard hint come from the pinned React Aria translations for 34 locales. The locale is the nearest `lang` attribute, then the document's, then the browser's. Override any string with `messages`.

## Actions, press timing and errors

A tag marked `data-ui-action` emits `ui-action` (with `key`, `reason`, `element`, `href` and modifier keys) when activated. `select-on-press-up` makes a mouse press select on release. An `error` part is referenced from the group's description list when it is rendered, and not when it has `hidden`.

## Not included

Hover and pressed states are not implemented yet. `aria-invalid` is not written. See the contract for the full list.
