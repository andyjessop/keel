# Autocomplete

`ui-autocomplete` binds a text input to a collection that stays on the page. As the user types, the collection is filtered in place, and the highlight moves through the visible items while focus stays in the input. The input owns the query. The collection owns selection and actions, because it is a ListBox underneath. Nothing here fetches data or chooses a value for the host.

The markup is an input and a collection, both marked with parts:

```html
<ui-autocomplete id="fruit">
  <input data-ui-part="input" aria-label="Search fruit">
  <div data-ui-part="collection" aria-label="Fruit">
    <div data-ui-part="item" data-ui-key="apple">Apple</div>
    <div data-ui-part="item" data-ui-key="apricot">Apricot</div>
    <div data-ui-part="item" data-ui-key="banana">Banana</div>
  </div>
</ui-autocomplete>
```

The element has no root role. The collection gets `role="listbox"` from the ListBox behaviour, and the input gets `aria-autocomplete`, `aria-controls` and, while an item is highlighted, `aria-activedescendant`.

## Setting it up

Options are JavaScript properties. The attributes cover the scalar cases only.

```js
const el = document.querySelector('#fruit');
el.options = {
  defaultInputValue: '',
  filter: (textValue, inputValue) => textValue.toLowerCase().includes(inputValue.toLowerCase()),
  collection: { selectionMode: 'single' },
};
```

| Option | Attribute | Meaning |
| --- | --- | --- |
| `defaultInputValue` | `default-input-value` | The starting query (uncontrolled). |
| `inputValue` | none | The query, controlled by the host. Its presence fixes the mode for the attachment. |
| `filter(textValue, inputValue, element)` | none | Keeps an item when it returns true. Without a filter nothing is hidden. |
| `disableAutoFocusFirst` | `disable-auto-focus-first` | After typing forward, leave nothing highlighted. Default false. |
| `disableVirtualFocus` | `disable-virtual-focus` | Stop moving the highlight through the input. The collection becomes directly tabbable. Default false. |
| `collection` | none | Options for the ListBox: selection mode, actions, disabled keys and so on. |

`containsFilter(locale)` is exported from `behaviours/autocomplete` for a filter that ignores case and accents. The caller passes the locale, so the collation rule is never implicit.

## Keys and focus

With virtual focus, typing and arrow keys stay in the input. Down and Up move the highlight, Home and End go to the first and last item, and Page Up and Page Down move by a page. Left and Right move the caret and keep the highlight. Enter activates the highlighted item (the collection decides whether that is a selection or an action). With nothing highlighted, Enter is the field's own key.

Typing forward highlights the first visible item unless `disableAutoFocusFirst` is set. Deleting text, or undoing or redoing, releases the highlight. Escape clears a non-empty query and releases the highlight; with an empty query it is left alone, so a dialog can close. Focus leaving the input keeps the highlight, and returning to the input shows the same item highlighted. Pressing the mouse on the input releases it without moving focus.

With `disableVirtualFocus`, the input never sets `aria-activedescendant`. Tab moves into the collection, which then handles its own keys.

## Composition

While an input method is composing, the query does not change: the list is not filtered and no request is made until composition ends. The end of composition is one request and one filter pass. A trailing `input` event that repeats the same text does nothing. Keys during composition are left to the input method. (The browser-side behaviour differs from React Aria, which filters on every change; the brief asks for the hold.)

## Events and state

`ui-input-request` is cancelable. Its detail is `{value, reason, inputType, originalEvent?}`, where `reason` is `input` (typed, including composition) or `escape`. Calling `preventDefault()` refuses the change: the input goes back to the accepted query, and the collection stays as it was.

`inputValue` is the accepted query, read-only. The autocomplete never fetches results and never takes the query from the results it is given. A host that fetches results should number its own requests, for example by counting `ui-input-request` events, and discard any answer that is no longer the latest.

Actions and selections are the collection's own. A ListBox `ui-action` is dispatched on the item, as it is for a bare listbox, and only when actions are on. Actions are on when `collection.actions` is true, or when `collection.onAction` is supplied, as in the ListBox model.

## Verification

`tests/browser/autocomplete.spec.js` has 41 cases covering the 14 requirements. They pass in Chromium, Firefox and WebKit. Composition is simulated with dispatched events, so no real input method has run. Pointer presses on the input use the shared `pointerPress` helper.
