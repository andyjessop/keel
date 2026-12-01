# Toolbar (`ui-toolbar`)

A toolbar is a container for a set of controls, such as buttons, toggle buttons, links
or text fields. Its job is keyboard navigation: the arrow keys move focus from one
control to the next, and Tab moves focus into the toolbar and out of it again as a
single route. The toolbar does not own the controls. Each one keeps its own value,
pressed or checked state, and press handling, and the toolbar never changes them.

The enhanced element is `<ui-toolbar>`. Plain markup works without any script, but the
arrow keys then do nothing, so a plain `<div role="toolbar">` only gives the name and
the role:

```html
<div role="toolbar" aria-label="Text formatting">
  <button type="button">Bold</button>
  <button type="button">Italic</button>
</div>
```

## Using the element

```html
<script type="module">
  import '/build/elements/toolbar.js';
</script>

<ui-toolbar aria-label="Text formatting" orientation="vertical">
  <button type="button">Bold</button>
  <button type="button">Italic</button>
</ui-toolbar>
```

- Give every toolbar a name with `aria-label` or `aria-labelledby`. Two toolbars on
  one page need different names, so that each is announced by its own name.
- `orientation` is `horizontal` (the default) or `vertical`. Horizontal uses Left and
  Right. Vertical uses Up and Down. The attribute is reflected as `aria-orientation`
  and as `data-ui-orientation`.
- In a horizontal toolbar inside a right-to-left context, Left moves forward and
  Right moves back.
- Set the orientation as a property with `element.options = { orientation }`. A new
  options object replaces the whole snapshot, so an omitted orientation returns to
  `horizontal`.

## Keys and focus

Focus moves through every focusable control inside the toolbar, in document order.
Moving past the first or last control stops there; it does not wrap. Disabled and
hidden controls are skipped, and a control that is only `aria-disabled` is still
reached, because the controls decide what their disabled state means.

Tab and Shift+Tab are handled as one route. Pressing Tab in the toolbar sends focus to
the last control, and the browser then carries focus out of the toolbar. Shift+Tab
does the same from the other end. When focus comes back into the toolbar with the
keyboard, it returns to the control it last left.

A text field keeps its own editing keys. In a horizontal toolbar, Left and Right move
the caret. A single-line text field lets Up and Down reach the toolbar in a vertical
toolbar. A textarea keeps Up and Down for its caret.

When the focused control is removed, focus moves to the control that followed it, or
to the one before it if nothing followed. Nothing else in the toolbar changes.

Nesting works as a boundary. A toolbar inside another toolbar gets the role `group`
and no keyboard handling of its own. A toggle button group inside a toolbar keeps its
own selection behaviour, and the outer toolbar moves focus through its buttons.

## What the toolbar writes

The toolbar writes its `role`, `aria-orientation` and `data-ui-orientation`, and it
restores each of them on disconnect to the value the host had. It writes no tabindex,
no style and no value.
