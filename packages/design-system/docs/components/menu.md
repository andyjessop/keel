# Menu

A menu is a list of actions that opens from a trigger, with optional selection, sections and nested submenus. Keel's menu is a controller that sits on top of the popover family: every level of the menu (the root menu and each submenu) is one popover attachment, so placement, focus restoration and dismissal come from the popover, while the menu adds keyboard navigation, typeahead, selection, hover intent for submenus, load-more and the menu ARIA roles.

Everything below is exercised by `tests/browser/menu.spec.js` in Chromium, Firefox and WebKit. The binding specification is `docs/implementation/contracts/menu.md` (revision 1, amendments A-1 to A-10). The "Known limits" section lists what the tests do not prove.

## Markup

```html
<ui-menu>
  <button type="button" data-ui-part="trigger">Actions</button>
  <div id="actions" data-ui-part="popup" aria-label="Actions">
    <div role="none"><button type="button" data-ui-part="item" data-ui-key="rename">Rename</button></div>
    <div role="none"><button type="button" data-ui-part="item" data-ui-key="duplicate">Duplicate</button></div>
    <hr data-ui-part="separator">
    <div data-ui-part="section" data-ui-key="view" data-ui-selection-mode="single">
      <span data-ui-part="header">View</span>
      <div role="none"><button type="button" data-ui-part="item" data-ui-key="list">List</button></div>
      <div role="none"><button type="button" data-ui-part="item" data-ui-key="grid">Grid</button></div>
    </div>
    <div data-ui-part="submenu">
      <div role="none"><button type="button" data-ui-part="trigger" data-ui-key="share">Share</button></div>
      <div id="share-menu" data-ui-part="popup" aria-label="Share">
        <div role="none"><a data-ui-part="item" data-ui-key="mail" href="mailto:">Email</a></div>
        <div role="none"><button type="button" data-ui-part="item" data-ui-key="copy">Copy link</button></div>
      </div>
    </div>
  </div>
  <div data-ui-part="status"></div>
</ui-menu>
```

The rows around the items (`div role="none"`) are only there so the items stack without CSS; use whatever layout you have.

| Part | Rules |
| --- | --- |
| `trigger` (root) | Exactly one, outside every `submenu`. A native `<button>` in `press` and `longPress` modes; any element (the region that answers the context menu) in `contextMenu` mode. |
| `popup` (root) | Exactly one, with a stable non-empty `id`. Name it with `aria-label` or `aria-labelledby`; if you do neither, the menu labels it by its trigger. |
| `item` | A native `<button>` or an `<a href>`. `data-ui-key` is required and must be unique across the whole tree (items, submenu triggers, keyed sections, load-more parts). The older `data-ui-item="id"` still works and supplies the key. The label is `data-ui-text` if present, else the text content. Never put another button, link or input inside an item. |
| `submenu` | A wrapper holding exactly one `trigger` (a native `<button>` with its own `data-ui-key`) and exactly one `popup`. It nests to any depth. The popup must stay inside the parent popup in the DOM, which the wrapper guarantees. |
| `section`, `header` | Group items in one popup. A section needs `data-ui-key` only when it has its own selection. Sections do not nest. |
| `separator` | `<hr>` or `data-ui-part="separator"`. |
| `label`, `description`, `shortcut`, `indicator` | Optional parts inside an item. The menu wires `aria-labelledby` and `aria-describedby` to them; `shortcut` is display only and registers no shortcut. |
| `empty` | Shown when a level has no items. |
| `load-more` | The sentinel at the end of a level (see Loading more). Needs `data-ui-key`. |
| `status` | One persistent empty container directly under the root, outside every popup. Announcements go here. Without it the menu is silent and injects nothing. |

A `ui-*` element or `[data-ui-root]` element inside the popup that is not a `submenu` wrapper is a separate instance; the menu ignores its parts.

Invalid structure is reported rather than guessed at. With the element, the error goes to `reportError`, `data-ui-ready` stays `"false"`, and the menu tries again on the next change to its subtree. With `attachMenu` it throws a `CollectionError` (keys) or `MenuStructureError` (everything else) and leaves nothing behind, so a second attach after fixing the markup works. Something that becomes invalid after a successful attach (a key edited into a duplicate) is reported once, the menu keeps its last valid snapshot and recovers on the next valid refresh.

## Using it

```js
import '@keel/design-system/elements/menu';

const menu = document.querySelector('ui-menu');
menu.options = {
  trigger: 'press',
  selectionMode: 'multiple',
  disabledKeys: ['duplicate'],
};
menu.addEventListener('ui-action', (event) => run(event.detail.key)); // dispatched on the item, bubbles
menu.addEventListener('ui-open-change', (event) => track(event.detail)); // { open, level, key }
menu.show();
```

Direct attachment uses the same controller with callbacks instead of events:

```js
import { attachMenu } from '@keel/design-system/behaviours/menu';

const handle = attachMenu(root, {
  trigger: 'longPress',
  selectionMode: 'multiple',
  defaultSelectedKeys: ['bold'],
  onValueRequest: (request) => request.value !== 'all' && request.value.length <= 2, // false refuses (uncontrolled only)
  onAction: (detail) => run(detail.key),
  onOpenChange: (open) => console.log(open),
});
handle.open('last');                 // open and focus the last eligible item
handle.update({ trigger: 'press' }); // a complete snapshot: omitted options revert to their defaults
handle.refresh();
handle.destroy();                    // idempotent, closes silently
```

`.options` and `update()` always take a complete snapshot. Initially an explicit option beats its attribute, which beats the default; a later attribute change updates that one field. Properties assigned before the element upgrades are recovered. Invalid values throw `TypeError` from `attachMenu()`, `update()` and the `.options` setter, leaving the previous state in force; an invalid attribute value is ignored (the element reports it). `attachMenu` needs a connected root and throws if the same root already has a menu attached.

### Options

| Option | Attribute | Default | Notes |
| --- | --- | --- | --- |
| `trigger` | `trigger` | `press` | `press`, `longPress` or `contextMenu`. |
| `disabled` | `disabled` | `false` | Disables the trigger, vetoes every way of opening and closes an open menu. |
| `defaultOpen` | `default-open` | `false` | Applied once per attachment, including after a reconnect. Ignored when `open` is defined. |
| `open` | none | `undefined` | Host-controlled open intent for the root. Defined at attach means controlled for the whole attachment. |
| `placement`, `offset`, `crossOffset`, `containerPadding`, `maxHeight` | same names, kebab-case | `bottom start`; offset `0` for a context menu | Root menu only. Submenus always open `end top`. |
| `side`, `align` | none | `bottom`, `start` | Legacy placement; ignored when `placement` is set. |
| `shouldFlip`, `boundaryElement`, `shouldUpdatePosition`, `skipAnimation` | `skip-animation` | popover defaults | Applied to every level. |
| `restoreFocus` | none | `true` | Root only. A submenu always returns focus to its trigger item. |
| `selectionMode` | `selection-mode` | `none` | `none`, `single`, `multiple`: the root channel. |
| `selectedKeys`, `defaultSelectedKeys`, `disallowEmptySelection` | `disallow-empty-selection` | none, empty, `false` | The root channel. A defined `selectedKeys` at attach makes it controlled. |
| `channels` | none | `{}` | One extra selection channel per section key or submenu trigger key. |
| `disabledKeys` | none | empty | Items disabled anywhere in the tree. |
| `shouldCloseOnSelect` | none | `undefined` | See Closing after an action. |
| `shouldFocusWrap` | none | `true` | ArrowDown on the last item wraps to the first, and ArrowUp the reverse. |
| `escapeKeyBehavior` | `escape-key-behavior` | `clearSelection` | Validated but inert, as in the original. |
| `submenuDelay` | `submenu-delay` | `200` | Hover delay in ms. A wrapper's `data-ui-delay` overrides it. |
| `loading` | `loading` | `false` | `true` or a list of `load-more` keys. |
| `scrollOffset` | `scroll-offset` | `1` | How far ahead of the end, as a fraction of the popup's height, the sentinel asks for more. |
| `messages` | none | English | `loadingMore`, `noResults`, `longPress`. |
| `onOpenRequest`, `onOpenChange`, `onValueRequest`, `onValueChange`, `onAction`, `onLoadMore` | events | none | Direct attachment only. |

Methods on the element and the handle: `open(focus?)` (`'first'`, `'last'` or `null`), `show()`, `hide()`, `update()`/`options` and `refresh()`. State: `isOpen`, `openSubmenus` (keys of the open path), `focusedKey`, `selectedKeys(channel?)`.

## Opening

| Mode | What opens it |
| --- | --- |
| `press` | Mouse or pen: pressing the trigger (on pointer down, with the popup focused, so a press, drag and release over an item activates it). Touch, keyboard (Enter, Space) and a virtual click open on the click, with the first item focused. ArrowDown and Alt+ArrowDown open at the first item, ArrowUp and Alt+ArrowUp at the last. A second press closes it. The trigger's click default is cancelled, so a `type="submit"` trigger does not submit its form. |
| `longPress` | Holding the press for 500 ms (mouse and touch), or Alt+Enter, Alt+Space, Alt+ArrowDown, Alt+ArrowUp. A plain click, Enter or arrow keeps its own meaning. The trigger gets an `aria-description` in the trigger's language (34 locales are ported), unless you wrote one. |
| `contextMenu` | The `contextmenu` event on the trigger region: the menu opens at the pointer position (or the trigger's centre for a keyboard-originated one) with no gap. |

A host `popovertarget` on the trigger is removed while attached and restored on destroy, so the browser's own toggle cannot also act.

### Controlled open and cancellation

Open follows the popover's intent-and-visibility protocol. `ui-open-change` (`{open, level, key}`, not cancelable) reports what the browser actually did; it arrives on the platform's `toggle` event, so two changes in one task coalesce. `ui-open-request` (cancelable) asks for a change, with reasons `trigger`, `command`, `escape`, `outside-press`, `focus-out`, `scroll` or `native`.

```js
menu.options = { open: false };
menu.addEventListener('ui-open-request', (event) => {
  if (event.target === menu) menu.options = { ...menu.options, open: event.detail.value };
});
menu.addEventListener('ui-open-change', (event) => {
  if (event.target === menu) menu.options = { ...menu.options, open: event.detail.open };
});
```

* Uncontrolled: not cancelling a request lets it proceed; `preventDefault()` keeps the menu as it was (this also works for Escape and outside presses).
* Controlled: the menu changes nothing until you assign a changed `open`. Intent is edge-triggered: if the browser closes the menu while your `open` is still `true`, assigning `true` again does nothing; move it to `false` and back.
* `show()`, `hide()` and `open()` are requests with reason `command` when controlled.
* Switching `open` between defined and `undefined` in `update()` throws.
* Events from submenus bubble to the root as well. The root's own events have `event.target === menu`; a submenu's `ui-open-change` is dispatched on its `submenu` wrapper with `level >= 1` and the trigger's key.
* The popup is a modal popover at the root (focus is contained, outside content is hidden from assistive technology and the document cannot scroll) and a non-modal popover for submenus. Because the root prevents scrolling, scrolling the document does not dismiss it; scrolling a submenu's parent popup closes the submenu.

## Keyboard, hover and typeahead

| Key | Effect |
| --- | --- |
| ArrowDown, ArrowUp | Next or previous enabled item, wrapping. |
| Home, End, PageDown, PageUp | First, last, a page down or up. |
| ArrowRight, ArrowLeft | Open a submenu (the key flips in right-to-left), enter it, or close it. |
| Enter, Space | Activate the focused item (Space is a search character while a typeahead search is active). |
| Escape | Close the innermost open level and return focus to its trigger. |
| Tab, Shift+Tab | Close the whole menu and continue from the trigger. The key is not prevented. |
| a character | Typeahead: prefix match on the labels, accent and case-insensitive, one second of buffer. |

Moving the mouse onto an enabled item focuses it (a stationary pointer does not steal focus back). Hovering a submenu trigger opens its submenu after `submenuDelay`; moving towards the open submenu keeps it open while the pointer travels in a corridor from the trigger to the submenu. Focus is real DOM focus: the menu never uses `aria-activedescendant`. Exactly one item has `tabindex="0"` while a level is open.

## Selection and actions

* Activating an item emits one `ui-action` on the item with `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey, originalEvent?}`. A submenu trigger emits no action; it opens its submenu.
* Selection is by channel. The root channel covers the items of the root level that are not in a section with its own mode. A section with `data-ui-selection-mode` (or a `channels[sectionKey]` entry) owns its items; a `channels[submenuKey]` entry owns the items of that submenu.
* A gesture that would change a channel emits one `ui-value-request` on the item (`{value, reason, key, channel, element, originalEvent?}`, cancelable). Uncontrolled: if not cancelled the change is committed and `ui-value-change` follows once. Controlled: assign the new `selectedKeys` to accept; assigning something else commits that instead; never assigning refuses.
* Order on one activation: `ui-value-request`, `ui-value-change`, `ui-action`, then the close (`ui-open-change {open: false}` for each open level, deepest first).
* `value` is `'all'` or an array of keys. A set may name keys that are not in the DOM yet (a section not rendered, items not loaded); they are kept and become checked when they arrive.
* Items get `menuitem`, `menuitemradio` (single) or `menuitemcheckbox` (multiple), with `aria-checked` and the `selected` token.

### Closing after an action

The decision cascades: the item's `data-ui-close-on-select`, then its channel (`channels[key].shouldCloseOnSelect` or the section attribute), then the `shouldCloseOnSelect` option, then the default. The default: Enter always closes; Space closes only on an item with no selection channel or on a link; mouse, pen, touch and virtual activation close unless the channel is `multiple`; a link always closes. Closing is `hide()`, so a controlled host sees a request with reason `command` and may refuse.

### Link items

An `<a href>` item is never prevented: the browser follows `href` and `target` and honours Ctrl, Meta and Shift, and the same click produces the one `ui-action` (with `href` and the modifiers). Space on an anchor is turned into a click on key release. The menu closes after the action, in a later task.

## Loading more

Put a `load-more` part with a `data-ui-key` after the last item of a level and set `loading` while your request runs. When the sentinel comes within `scrollOffset` of the visible end (or is visible when the popup opens), the menu dispatches `ui-load-more {reason: 'sentinel', key}` on the part, once per cycle. No further request is made while `loading` is `true`. When loading ends and items arrived, a sentinel that is still visible asks once more. When loading ends with no new items (a failure or the end of the data) the menu does not ask again until the user scrolls the sentinel out of view and back. While loading, a `load-more` part with content gets `role="menuitem"` and `tabindex="-1"`, and the part and its popup carry `data-ui-activity="loading"` (`idle` otherwise). The `status` part announces "Loading more." when loading starts; an emptied menu announces "No results.". Both are replaceable with `messages`.

## What the controller writes

| Element | Writes |
| --- | --- |
| root | `data-ui-root="menu"`, `data-ui-ready`, `data-ui-state` tokens `open` and `disabled` |
| root trigger | `aria-haspopup="menu"` (not for `contextMenu`), `aria-expanded`, `aria-controls`, `disabled`, an `id` when the popup needs a label, `aria-description` in `longPress` mode |
| popup | `role="menu"`, `tabindex="-1"`, `popover="manual"`, `aria-labelledby` when the host named it neither way, `data-ui-state="empty"`, `data-ui-activity`, `data-ui-trigger="menu"`, `data-ui-placement`, position styles |
| item | `role`, `aria-checked`, `aria-disabled="true"` (only when disabled by `disabledKeys`), roving `tabindex`, `data-ui-key` for the `data-ui-item` alias, `data-ui-state` tokens `selected`, `disabled`, `pressed`, `highlighted`, `expanded` |
| submenu trigger | `aria-haspopup`, `aria-expanded`, `aria-controls`, and a native `disabled` while `disabledKeys` names it |
| `section`, `header` | `role="group"` with `aria-labelledby`; `role="presentation"` |

On destroy (or removing the element) every write is restored if it is still what the controller wrote; a value the host wrote in the meantime stays. The host's `popover="auto"` is put back.

## Form behaviour

A menu is not a form control. It writes no `name`, no hidden input and takes no part in `FormData`.

## Migration notes

Compared with the previous `ui-menu` and `attachMenu`:

1. A mouse or pen press opens on pointer down, not on click. Touch, keyboard and assistive technology still open on the click.
2. The popup is written `popover="manual"` while attached (restored on destroy); the controller dismisses through requests, so a controlled host can refuse an Escape or outside press.
3. `ui-action` detail is `{key, reason, element, href, ...modifiers}` (no `id`), dispatched on the item and bubbling to the root. Direct `onAction` receives the detail. The React `Menu` keeps its `onAction(id: string)` signature.
4. Enabled items no longer carry `aria-disabled="false"`; `aria-disabled="true"` is written only for disabled ones.
5. The focused item has `tabindex="0"` while open; the others have `-1`.
6. `hide()` closes through the popover, which restores focus to the trigger when the menu owned it.
7. Focus leaving the open menu closes it.
8. The trigger's click default is cancelled in `press` mode.
9. Items are identified by `data-ui-key` (the `data-ui-item` alias still works), unique across the whole tree, on a native button or `a[href]`.
10. `ui-open-change` is `{open, level, key}`; changes of nested levels bubble to the root.
11. The `value` and `input-value` attributes are no longer observed (they never did anything).
12. Typeahead waits one second (it was 500 ms) and compares with the locale collator.
13. The menu closes when a submenu's parent popup scrolls (the root prevents document scrolling instead).
14. Space on a selectable item does not close the menu; Enter always does.
15. An unnamed popup is labelled by its trigger.
16. The element reports `data-ui-ready`.

The React adapter only narrows its types (`disabled`, `defaultOpen`, `side`, `align`, `onOpenChange`, string `onAction`) and renders `data-ui-key` as well as `data-ui-item`.

## Known limits

* Submenus two levels deep depend on a fix in the shared `src/internal/overlay.ts` (a nested popup that is fixed-positioned must not be treated as clipped by the overflow of the popups above it). Until it lands, a submenu inside a submenu does not open (its popup is treated as clipped and closed straight away). The patch is listed in the implementation report.
* Real assistive technology (announcement of `menuitemradio`, the long-press description, the loading row), real IME composition, physical touch long press, the iOS context menu and the operating system's keyboard context-menu keys are not covered; the tests dispatch real browser events for the parts they simulate. A virtualised menu is the virtualizer family's scenario.
* The source's underlay that swallows the dismissing outside press is host rendering and is not generated.
