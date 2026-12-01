# TokenField

`ui-token-field` is an editor for mixed text and atomic tokens: a tag input, a mention field or a structured search box. Its value is a `TokenFieldValue`, an ordered list of text and token segments with one selected range. It is not a string and not a set of selected keys. Tokens are atomic: a caret never sits inside one, and Backspace or Delete removes a whole token.

## Markup

```html
<ui-token-field name="tags">
  <span data-ui-part="label" id="tags-label">Tags</span>
  <div data-ui-part="input" id="tags" role="textbox"></div>
</ui-token-field>
```

The editing surface must be empty. The controller renders the document into it, one node per segment.

## Usage

Set options before the element connects, or at any time after:

```js
const field = document.querySelector("ui-token-field");
field.options = {
  defaultValue: new TokenFieldValue([
    { type: "text", text: "Assigned to " },
    { type: "token", text: "Ada", value: { id: 7 } },
  ]),
  onValueRequest: ({ value, reason }) => reason !== "paste",  // return false to refuse an edit
};
```

Use `value` instead of `defaultValue` for a controlled field. A controlled field shows only the document the host passes back. Structured values (documents, callbacks) are options, never attributes.

## Events

- `ui-value-request` (cancelable): an edit is about to change the document. Detail `{value, reason, originalEvent}`. Cancelling restores the previous document.
- `ui-value-change`: the segments changed after an accepted edit. Detail `{value, reason}`.
- `ui-submit-request` (cancelable): Enter was pressed. The element always submits on Enter, and Shift+Enter inserts a newline only where `allows-newlines` is set (WebKit maps Shift+Enter to submit).

## Forms

With `name`, the field submits a hidden input whose value is JSON: `{"version":1,"segments":[{"type":"text","text":"..."},{"type":"token","text":"..."}]}`. Typed token values are not part of the form; read them from `value`. A form reset restores `defaultValue`.

## Limits

Mention suggestions, the host token renderer and scroll-into-view are not implemented yet. The full behaviour, decisions and gaps are in `docs/implementation/contracts/token-field.md`.
