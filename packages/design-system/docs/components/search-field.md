# Search field

`ui-search-field` is a text field for a search query, with a clear button and the keyboard behaviour a search box needs: Escape clears a non-empty query, and Enter hands the query to the host. It is built on `ui-text-field`'s value channel and on the button family for the clear part. Its contract is `docs/implementation/contracts/search-field.md` (frozen, revision 1, with the orchestrator's amendments A-1 to A-11).

The search field does not search. It owns the query, its clear behaviour and the submit request. Suggestions, results, loading and failure belong to the host.

## Anatomy

```html
<ui-search-field>
  <label for="search-query" data-ui-part="label">Search</label>
  <input id="search-query" data-ui-part="input" type="search" name="query">
  <button type="button" data-ui-part="clear">Clear search</button>
  <span data-ui-part="error" hidden></span>
</ui-search-field>
```

The input is a native `<input>`. If it has no `type` attribute, the search field writes `type="search"` and removes it again on destroy. The clear part is optional. When it is present, the search field sets its native `disabled` state while the field is disabled or read-only, excludes it from the tab order, and gives it the localised name "Clear search" when the host supplies no name.

## Using it

```js
import '@keel/design-system/elements/search-field';

const field = document.querySelector('ui-search-field');

// Enter. Cancelling takes over the submission; leaving it alone lets the browser submit the form.
field.addEventListener('ui-submit-request', (event) => {
  event.preventDefault();
  runSearch(event.detail.value);
});

// Escape and the clear button both arrive as reason 'clear'. Cancelling keeps the query.
field.addEventListener('ui-value-request', (event) => {
  if (event.detail.reason === 'clear' && hasUnsavedDraft()) event.preventDefault();
});

// Uncontrolled: an accepted change, once.
field.addEventListener('ui-value-change', (event) => console.log(event.detail.value, event.detail.reason));

// Controlled: any defined value makes the host the owner of the query.
field.options = { value: 'shoes' };
```

Direct attachment, for hosts that prefer callbacks:

```js
import { attachSearchField } from '@keel/design-system/behaviours/search-field';

const handle = attachSearchField(root, {
  onValueRequest: ({ value, reason }) => reason !== 'clear' || !hasUnsavedDraft(),   // false refuses
  onValueChange: ({ value, reason }) => console.log(value, reason),
  onSubmitRequest: ({ value }) => { runSearch(value); return false; },              // false consumes Enter
});
handle.update({ defaultValue: '', onValueRequest, onValueChange, onSubmitRequest }); // a complete snapshot: resupply the callbacks
handle.destroy();
```

`update()` replaces the whole options snapshot, so callbacks you want to keep must be passed again.

## Keys and the clear button

Escape clears only when the field is editable, is not composing, has text, and no earlier owner has already prevented the key. A key the field consumes is prevented and does not propagate, so a dialog or other ancestor never sees it. Escape on an empty field is left alone, so an enclosing dialog receives it. A cancelled clear still consumes the key, as the source does.

Enter raises `ui-submit-request` when the field is editable and not composing. If the host cancels it, the browser's implicit form submission is suppressed. If not, the browser submits as usual. A read-only field raises no request, so Enter submits the form natively there.

A clear by the button raises the same request as Escape, with the click as its `originalEvent`. The button keeps focus off itself on a pointer press and moves focus to the input, so a touch keeps the software keyboard open. A keyboard or virtual activation leaves focus on the button until the clear completes, which lets the button's click clear the query; focus then returns to the input.

## Engine differences

These were measured with Playwright 1.65.1 on Chromium, Firefox and WebKit, and each one is asserted in the test suite.

| Behaviour | Chromium | Firefox | WebKit |
| --- | --- | --- | --- |
| Native Escape clear of a non-empty `type="search"` input | Yes, with `input` and `search` | Yes, with `input` only | No |
| Native cancel button (the `x` inside the input) | Yes, clears with `input` and `search` | Not drawn; the click has no effect | Yes, clears with `input` only |
| `search` event on Enter | Yes, for a non-empty query | No | No |
| Tab reaches a button | Yes | Yes | No (macOS, D-043) |

Because the controller consumes Escape, the native clear never runs for a keystroke that the field handles, so a clear happens once. The native cancel button is not hidden, because hiding it needs authored CSS, which is out of scope here. A click on it is an ordinary input edit and is reported with reason `input`, not `clear`. The field never relies on the `search` event.

## Focus and state

The input keeps native focus, editing, selection and IME. The clear part is outside the tab order. The field adds no focus trap and no roving tabindex. Its projections are the form field's (`empty`, `disabled`, `readonly`, `invalid`, `dirty`, `touched`) and its readiness. It writes no style.

## Limits and differences from the source

- The clear part is optional. The source always renders one.
- A clear press on an already empty field produces nothing. The source still calls `onClear`.
- A keyboard or virtual activation does not move focus into the input when it starts. The source does, which would let the activating Space type into the query.
- A clear raised by a native cancel click is `input`, not `clear`.
- Touch is emulated (`hasTouch` contexts). Physical touch, assistive technology and screen reader behaviour are not covered by this suite.
- The contract's text-field revision 2 adds the `clear` reason. An unmodified `propose(value)` still uses `command`.
