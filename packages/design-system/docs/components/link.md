# Link

`ui-link` wraps a native link. The anchor stays the navigation owner, so every browser behaviour that a plain `<a href>` has (middle-click, context menu, download, `target`) keeps working. The element adds a disabled state, a current marker read from `aria-current`, and the shared press phases.

## Markup

```html
<ui-link><a href="/settings" data-ui-part="link">Settings</a></ui-link>
```

A plain anchor needs no element. Put `data-ui-part="link"` on it and attach with `attachLink(anchor, options)`.

A link without a destination is an ordinary element with `data-ui-part="link"`, for example `<span data-ui-part="link">Docs</span>`. It takes the link role and joins the Tab order. Enter and a click activate it, and it never navigates.

## Attributes

| Attribute | Meaning |
| --- | --- |
| `disabled` | Blocks activation (mouse, Enter, middle-click). The `href` stays. The Tab order is skipped. |
| `auto-focus` | Focuses the link once, when it is first attached. |
| `exclude-from-tab-order` | Skips the link in Tab navigation. |
| `prevent-focus-on-press` | Stops a pointer press from moving focus. Always on while disabled. |

Navigation attributes (`href`, `target`, `rel`, `download`, `hreflang`, `ping`, `referrerpolicy`) are written on the anchor, as usual. `aria-current` is written by the host; a value other than `false` sets the `current` token.

## Events

- `ui-action` fires on each permitted activation, with `{id, pointerType, originalEvent}`. Navigation does not depend on it, and a modified click also fires it.
- `ui-press` carries the press phases (`start`, `change`, `up`, `end`).

## State

`data-ui-state` can contain `disabled`, `pressed` and `current`. Hover and focus are styled with `:hover`, `:focus` and `:focus-visible`.

## Not yet included

Client-side routing is not wired in. A router integration needs a cancelable navigation event, which is an open decision for the orchestrator. Until then, a link navigates by the browser's own rules.
