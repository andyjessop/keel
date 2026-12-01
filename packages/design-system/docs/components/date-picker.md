# Date picker

`<ui-date-picker>` lets someone type a date into segments, or choose one from a calendar in a popup. Both routes set the same value, and the form submits it under the name you give the field.

It is built from three parts of the design system: a date field (the segments), a popover (the popup, its placement and dismissal) and a calendar (the grid in the popup). You write the markup. The picker finds its parts by their `data-ui-part` names and attaches the field, the popover and the calendar itself.

## Markup

```html
<form>
  <ui-date-picker id="start" lang="en-US" generate-parts default-value="2026-03-14">
    <span id="start-label" data-ui-part="label">Start date</span>
    <div data-ui-part="group">
      <div data-ui-part="field">
        <div data-ui-part="input"></div>
        <input type="hidden" data-ui-part="value" name="start">
      </div>
      <button type="button" id="start-trigger" data-ui-part="trigger">Choose</button>
    </div>
    <div id="start-popup" data-ui-part="popup" popover="auto">
      <div id="start-dialog" role="dialog" data-ui-part="dialog">
        <div data-ui-part="calendar">
          <header>
            <button type="button" data-ui-part="previous">Previous</button>
            <h2 data-ui-part="heading"></h2>
            <button type="button" data-ui-part="next">Next</button>
          </header>
          <table data-ui-part="grid"><thead data-ui-part="grid-header"></thead><tbody data-ui-part="grid-body"></tbody></table>
        </div>
      </div>
    </div>
  </ui-date-picker>
</form>
```

The `generate-parts` attribute tells the field and the calendar to draw their own segments and grid. Leave it out if your page renders them itself; then listen for `ui-view-change` on the picker and call `refresh({ viewRevision, part })` once you have drawn the descriptor (see below).

Give the trigger and the popup an `id`, and give the label an `id` when it exists. The picker uses those IDs to name the trigger and the dialog.

## Value

Set the value with `default-value` for a starting value, or set `value` through the element's `options` for a value the host controls. A date is written `2026-03-14`. A date and time is written `2026-03-14T09:30:00`, and a zoned value keeps its zone.

Set `granularity="minute"` (or `hour` or `second`) when the value has a time. Without a time, the picker works with dates only.

```js
const picker = document.getElementById("start");
picker.options = { value: "2026-03-20", shouldCloseOnSelect: false };
```

## Events

| Event | Detail | Cancelable | When |
| --- | --- | --- | --- |
| `ui-value-request` | `{ value, iso, reason, originalEvent? }` | yes | A segment edit, a calendar choice, a reset or a close commit is about to change the value. `preventDefault()` refuses it. |
| `ui-value-change` | `{ value, iso, reason }` | no | An accepted change has been made (uncontrolled pickers). |
| `ui-open-request` | `{ value, reason, originalEvent? }` | yes | The popup is about to open or close. `preventDefault()` refuses it. Use `open` (below) to control it. |
| `ui-open-change` | `{ open }` | no | The popup became visible or hidden. |
| `ui-view-change` | `{ part, view, revision, reason }` | no | A child (`field` or `calendar`) has a new descriptor for the host to render. |

`reason` is one of the segment reasons (`input`, `increment`, `decrement`, `page`, `home`, `end`, `clear`, `blur`, `reset`), `select` for a calendar choice, or `close` for a time value committed when the popup closes.

For a controlled value, the picker waits for your `value` option. Refuse a change with `preventDefault()` and the value stays where it was. Accept it by setting `value` to the new date (synchronously or later).

## Behaviour

Choosing a date closes the popup and returns focus to the trigger, unless `shouldCloseOnSelect` is `false`. It can also be a function, read each time a date is chosen. Escape and an outside press close the popup as well. The picker opens with a click on the trigger, Enter on the trigger, or Alt+ArrowDown or Alt+ArrowUp in a segment. Focus lands on the calendar's date: the value, else the placeholder, else today.

`disabled` disables the trigger and the segments. `readonly` keeps the value visible in the form and stops editing and opening. `invalid` and `required` go to the field, which shows the message.

## Methods and readouts

To control the popup yourself, set `open` through the options. The picker then asks before opening or closing, through `ui-open-request`, and shows the popup only when you set `open: true`. Escape and an outside press still close the popup, and the picker only reports those. `defaultOpen` shows the popup when the picker attaches.

`show(invoker?)` opens the popup and `hide()` closes it. `focus()` moves focus into the first segment. `value` is the accepted value and `open` says whether the popup is visible. `update(options)` replaces the whole options object, so an omitted option goes back to its default. `refresh()` re-reads the parts you have changed, and `refresh({ viewRevision, part })` acknowledges a descriptor you rendered.

## Limits

The strings come from the design system's ported set for 34 locales. A language without its own set falls back to its language, then to English. The picker has no autofill-only input, so a browser's autofill does not fill it. It does not offer a time field of its own; a time value is typed into the segments.
