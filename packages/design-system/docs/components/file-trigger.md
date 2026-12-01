# File trigger

A file trigger is a button that opens the browser's file chooser. It is a native `<button>` connected to a native `<input type="file">`, and Keel adds only the connection between them: the button opens the input, and each choice the user makes is delivered to your code as a `FileList`. The browser draws the chooser, decides what it looks like on each platform and owns the files. Keel does not upload anything.

The contract this page summarises is `packages/design-system/docs/implementation/contracts/file-trigger.md`.

## Markup

```html
<ui-file-trigger id="docs">
  <button type="button" data-ui-part="trigger">Choose files</button>
  <input type="file" data-ui-part="input" name="docs" hidden>
</ui-file-trigger>
<script type="module">
  import '@keel/design-system/elements/file-trigger';

  const trigger = document.getElementById('docs');
  trigger.options = {
    acceptedFileTypes: ['image/png', 'image/jpeg'],
    allowsMultiple: true,
  };
  trigger.addEventListener('ui-files', (event) => {
    upload(event.detail.files);
  });
</script>
```

The `<input>` must be hidden by you. Either put the `hidden` attribute on it, as above, or hide it with your own CSS. Keel writes no visual styles, so an input without either is visible, which is the browser's own chooser control.

The `<button>` is the trigger. A `type` you leave out defaults to `button`, so the trigger never submits a form by accident. An explicit `type` is never changed.

## Options

Options are set as a property on `<ui-file-trigger>`, or as an argument to `attachFileTrigger` (see below). Each assignment is a complete snapshot: a field you leave out reverts to its default.

| Option | Default | Native effect |
| --- | --- | --- |
| `acceptedFileTypes` | none | The input's `accept`, the array joined with commas. This is a filter in the chooser, not a check on the contents. Validate the files yourself. |
| `allowsMultiple` | `false` | The input's `multiple`. Attribute: `allows-multiple`. |
| `acceptDirectory` | `false` | The input's `webkitdirectory`, so the chooser picks a folder. Attribute: `accept-directory`. |
| `defaultCamera` | none | The input's `capture`: `user` or `environment`. Browsers on desktops usually ignore it. Attribute: `default-camera`. |
| `disabled` | `false` | Sets the `disabled` attribute on the trigger and the input, and removes it again when cleared. Attribute: `disabled`. |

`acceptedFileTypes` is an array, so it is only ever a property. The other options also work as attributes on the element.

## Events and callbacks

The element dispatches `ui-files` once per delivered selection, with `detail: { files, reason }`:

- `files` is a `FileList` you can keep. Keel copies the browser's list before it hands it over, so the list still holds its files after the user chooses again. The `File` objects are the ones the browser chose.
- `reason` is `chooser` when the selection followed a press on the trigger, and `input` when the input changed without one (for example a script set its files).

`ui-files` is not cancelable. Nothing is delivered when the user cancels, or when a chooser returns no files, so the previous selection that your code holds stays as it was.

With `attachFileTrigger`, the same information arrives as `onSelect(files, reason)`.

## Choosing the same file again

Activating the trigger first clears the input, which is what the source library does too. Without that step, browsers do not report a second choice of the same file. So choosing `report.pdf` twice in a row delivers it twice.

## Forms

The input is a real form control. Its `name` is native, so the file is part of the form's data when the form submits, and it is cleared by `form.reset()`. A disabled input is left out of the form data, as the platform does for any disabled control. Keel adds no hidden inputs, so nothing is submitted twice.

## Activation

A click, Enter or Space on the trigger opens the chooser once. The trigger activates through the native `click` event, the same as every other Keel button, so a disabled trigger or an input that is itself disabled does not open the chooser. The browser still decides whether a chooser can open at all. Its rule that a chooser needs a user action still applies to script-started clicks; this suite does not test that rule.

## Disconnecting and reconnecting

Removing the element, or calling `destroy()`, stops listening for the input. A chooser that was already open can still return files, but those files are not delivered. Reconnecting the element attaches it again with one set of listeners, so one selection gives one delivery.

## Direct attachment

Use `attachFileTrigger` when you do not want the element. The root must contain one trigger button and one file input.

```js
import { attachFileTrigger } from '@keel/design-system/behaviours/file-trigger';

const handle = attachFileTrigger(document.querySelector('#docs'), {
  allowsMultiple: true,
  onSelect(files, reason) {
    upload(files);
  },
});

handle.update({ allowsMultiple: false }); // a complete snapshot
handle.destroy();
```

## What Keel does not do

- It does not upload, track progress or record the outcome of an upload. Those belong to your code, and a cancelled chooser is not an error.
- It does not use `display: none` on the input. The source library does; Keel leaves hiding to you.
- It does not publish an `activity` or `result` state. Opening the chooser is not work in progress, so the element does not report `working`.
- It cannot promise to close a chooser that is already open when the element is removed. The operating system owns that dialog.
- `accept` filters what the chooser shows. It does not check what the files contain.

## Browser notes

The test suite runs Chromium, Firefox and WebKit through Playwright and answers every chooser with the files it needs. Cancelling a real chooser cannot be driven from there, so the cancel path is tested with a simulated event. Playwright's Firefox also fires `cancel` as the chooser opens, before the files arrive. Keel handles that order, so the selection is still labelled `chooser`. No assistive technology or mobile device was tested.
