# Group (`ui-group`)

A group is a semantic boundary around related controls. It gives them a role and
a name, projects three conditions that belong to the group as a whole (disabled,
read-only and invalid), and lets styling see whether focus is inside it. It does
not change its children. A disabled group leaves its inputs enabled, and it sends
no event of its own.

The enhanced element is `<ui-group>`. Plain markup works without any script:

```html
<div role="group" aria-label="Date controls">
  <input aria-label="Date">
  <button type="button">Choose date</button>
</div>
```

## Using the element

```html
<script type="module">
  import '/build/elements/group.js';
</script>

<ui-group role="region" aria-label="Billing address" disabled>
  <input aria-label="Street">
  <input aria-label="Postcode">
</ui-group>
```

- `role` is a native attribute: `group` (the default, written only when you do not
  supply one), `region` or `presentation`. A `region` needs a usable name, either
  `aria-label` or `aria-labelledby` pointing at text. Until it has one the element
  stays `data-ui-ready="false"` and does nothing else.
- `disabled`, `readonly` and `invalid` are boolean attributes. Each one
  projects a token, `disabled`, `readonly` or `invalid`, in `data-ui-state`.
- If you do not set `disabled` or `invalid`, a host `aria-disabled` or
  `aria-invalid` of any value except `"false"` acts as the fallback. The group
  never writes an ARIA attribute itself.
- Set structured options with `element.options = { disabled, readOnly, invalid }`.
  Each assignment replaces the complete snapshot, and omitted fields take their
  defaults.

## Direct attachment

Code that owns its own markup can attach the same controller to any element:

```js
import { attachGroup } from "/build/behaviours/group.js";

const handle = attachGroup(document.querySelector("[data-ui-part=group]"), { readOnly: true });
handle.update({ disabled: true });
handle.refresh();
handle.destroy();
```

Direct attachment throws a `TypeError` for a non-boolean option and a
`GroupStructureError` for an unsupported role or an unnamed region.

## Focus and hover

Hover and focus-within are native. Use `:hover` and `:focus-within` on the group.
Focus-visible within the group is the attribute `data-ui-focus-visible="true"`.
It follows the input modality rather than the browser's `:focus-visible`: a
keystroke in a text field does not make the group focus-visible after a pointer
focus. A group that is disabled still matches `:hover`. A style that should not
apply while disabled can use `:hover:not([data-ui-state~="disabled"])`.

## Composing another family

A composing family uses plain `<div data-ui-part="group" role="group">` and does
not wrap its own parts in `<ui-group>`, because a `ui-*` element is an instance
boundary and hides its parts from the enclosing family's queries. To project the
group conditions on that div, the composer writes the `data-ui-state` tokens
itself through its own lifetime and `projectTokens`. It must disable its own
steppers or inputs; the group never does that.

The contract is `packages/design-system/docs/implementation/contracts/group.md`.
