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
- `ui-navigate-request` is cancelable. It is raised when an enabled click or Enter would make the anchor navigate within the same app: the same origin, no `target` other than `_self`, no `download` attribute, and no modifier key. Its detail is `{href, target, reason, originalEvent}`. `href` is the link's `href` as written, `target` is its value or null, and `reason` is `'press'`. A link that leaves the app, opens a new tab, downloads, or is clicked with a modifier does not raise it. A disabled link raises nothing.

## Client-side navigation

The package has no router, so it never moves the page itself. If nothing cancels the request, the anchor navigates in the browser as usual. If a listener cancels it, the browser does not navigate, and the host does the navigation instead. This is how a Keel app uses a router. The listener below is a sketch in plain JavaScript, not React code. `navigate` is a placeholder for your router's own action.

```js
document.addEventListener('ui-navigate-request', (event) => {
  event.preventDefault(); // the browser will not navigate
  store.dispatch(navigate(event.detail.href)); // your router's navigation action
});
```

The listener sits on the document, so it sees the request from any link in the app. Because a modified click or a new-tab link never raises the request, the host never has to check for those. A page that calls `attachLink` directly gets the same detail through the `onNavigateRequest` option instead, and returning `false` from that option cancels the request.

## State

`data-ui-state` can contain `disabled`, `pressed` and `current`. Hover and focus are styled with `:hover`, `:focus` and `:focus-visible`.

## Not yet included

Routing itself is not included. The package raises `ui-navigate-request` and the host's router handles it, as described above. Hover events are not dispatched; style hover with `:hover`.
