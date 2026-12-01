# Breadcrumbs

`ui-breadcrumbs` renders a trail of links to the current page. It is a labelled `<nav>` landmark around an ordered list. Each crumb is a native anchor, so the browser's own link behaviour (middle-click, context menu, `target`, download) keeps working. The last crumb is the current location.

## Markup

```html
<ui-breadcrumbs>
  <nav data-ui-part="breadcrumbs"><ol>
    <li data-ui-part="breadcrumb" data-ui-key="home"><a href="/" data-ui-part="link">Home</a></li>
    <li data-ui-part="breadcrumb" data-ui-key="settings"><a href="/settings" data-ui-part="link">Settings</a></li>
    <li data-ui-part="breadcrumb" data-ui-key="profile"><span data-ui-part="label">Profile</span></li>
  </ol></nav>
</ui-breadcrumbs>
```

A static trail needs no element. Put `data-ui-part="breadcrumbs"` on the `<nav>` and attach with `attachBreadcrumbs(nav, options)`.

Every crumb needs a stable `data-ui-key`, unique within the trail. Each crumb also needs exactly one content part: `data-ui-part="link"` on an anchor, or `data-ui-part="label"` on text. Put any separator inside the crumb with `aria-hidden="true"`, so it is not read as part of the name.

## Behaviour

- The landmark is named `Breadcrumbs` in the language of the nearest `lang` attribute, using the label React Aria gives for that locale (34 locales). A non-empty `aria-label` on the `nav` replaces it.
- The last crumb has `aria-current="page"`. It is the current location, so it does not activate. Any other crumb carries no `aria-current`.
- A crumb does not activate when it is current, when it has `data-ui-disabled`, `disabled` or `aria-disabled="true"`, or when the trail is disabled. A disabled crumb keeps its `href` but is out of the Tab order and does not take focus on a press.
- Enabled crumbs keep their native navigation. A modified click or a middle click does not raise a navigation request.
- Route changes are read from the DOM. Add, remove or reorder crumbs, or change `href` or `aria-current`, and the controller follows. It never moves focus.

## Attributes

| Attribute | Meaning |
| --- | --- |
| `disabled` (on `ui-breadcrumbs`) | Disables every crumb as a group. |

## Events

- `ui-action` fires on the crumb (`li`) for each permitted activation. Its detail is `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey, originalEvent}`. `reason` is `pointer`, `keyboard`, `touch`, `pen` or `virtual`.
- `ui-navigate-request` is the link family's cancelable request, raised on the crumb. Its detail is the link's `{href, target, reason, originalEvent}` plus `key` and `element`. Cancelling it prevents the native navigation, so the host can navigate itself.

## Direct attachment

`attachBreadcrumbs(nav, { disabled, onAction, onNavigateRequest })` takes the same options as callbacks. `onNavigateRequest` returning `false` cancels the navigation. `update(options)` replaces the complete option set. `refresh()` rescans the trail, and `destroy()` restores everything the controller wrote.

## Duplicate keys

Two crumbs with the same `data-ui-key` are an invalid trail. Direct attachment throws a `CollectionError`. The element reports the error and stays unready.
