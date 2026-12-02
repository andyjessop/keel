# Modal (`ui-dialog`)

`ui-dialog` enhances a native modal `<dialog>`. The browser owns modality, the top layer, the inertness of the rest of the page and whether the dialog is actually open. The component adds what the platform does not: a request protocol for opening and dismissing, initial focus, conditional focus restoration, backdrop dismissal, an optional trigger relationship, naming fallbacks, scroll prevention, hiding the page from assistive technology while the dialog is open, and an optional entry and exit phase for host animations. It adds no focus trap and never simulates modality: it calls `showModal()` and `close()` and observes the result.

The family covers four parts of the source design: a trigger (`DialogTrigger`), the backdrop and content container (`ModalOverlay` and `Modal`, both the one native dialog here) and the dialog's semantics (`Dialog`: title, description, close, role). Everything below is exercised by `tests/browser/modal.spec.js`.

## Markup

```html
<ui-dialog>
  <button type="button" data-ui-part="trigger">Edit profile</button>
  <dialog data-ui-part="dialog" aria-labelledby="edit-title">
    <h2 id="edit-title" data-ui-part="title">Edit profile</h2>
    <button type="button" data-ui-part="close" aria-label="Close">x</button>
    <div data-ui-part="content">
      <label>Name <input type="text" name="name"></label>
    </div>
    <div data-ui-part="footer">
      <button type="button">Cancel</button>
      <button type="button">Save</button>
    </div>
  </dialog>
</ui-dialog>
```

| Part | Count | Notes |
| --- | --- | --- |
| `dialog` | exactly one | A native `<dialog>`. Without one the element waits (`data-ui-ready="false"`). Two, or a non-dialog, is reported as an error and the element stays unready until corrected. An `open` attribute authored on it is also an error: modal dialogs are opened by the controller. |
| `trigger` | zero or one | Beside the dialog, not inside it. A press opens the dialog; `aria-expanded` and `aria-controls` mirror it. |
| `title`, `description` | zero or one each | Inside the dialog. Used for the naming fallbacks below. |
| `close` | any number | Inside the dialog. Activating one asks to close. |
| `content`, `footer` | zero or one each | Inside the dialog. Only the default initial-focus search reads them. `.ui-dialog-content` and `.ui-dialog-footer` still work as aliases. |

A `ui-dialog` or any element with `data-ui-root` inside the dialog is a separate instance; its parts are never claimed by the outer dialog.

## Naming

Markup you write always wins. The controller fills gaps only:

1. A host `aria-label`, or a host `aria-labelledby`, is left alone.
2. Otherwise a `title` part names the dialog (it gets a generated `ui-dialog-<n>` id if it has none).
3. Otherwise the `trigger` part names it.
4. A dialog authored with `role="alertdialog"` whose host has no `aria-describedby` is described by the `description` part. A plain dialog is never auto-described.

The controller never writes `role`, `aria-modal` or `aria-haspopup`. Author `role="alertdialog"` on the `<dialog>` yourself. An unnamed dialog still works; it simply has no accessible name.

## Opening and closing

```js
import '@keel/design-system/elements/dialog';

const dialog = document.querySelector('ui-dialog');
dialog.addEventListener('ui-open-change', (event) => console.log('visible:', event.detail.open));
dialog.show();                      // or press the trigger part
dialog.show(somebutton);            // somebutton gets focus back on close
dialog.hide();
```

`default-open` opens the dialog once at each attachment. `show()` and `hide()` act directly and never raise a request.

### Requests and observed changes

| Event | Cancelable | `detail` |
| --- | --- | --- |
| `ui-open-request` | yes | `{value, reason, originalEvent?}` |
| `ui-open-change` | no | `{open}` |

`reason` is `trigger` (the trigger part), `command` (`show()` and `hide()` of a controlled dialog), `escape`, `outside-press`, `close-button` or `native` (a platform close request such as `requestClose()` on a controlled dialog). Both events bubble, are composed and are dispatched from the `ui-dialog`.

An uncontrolled dialog sends a request before every trigger press and dismissal; calling `preventDefault()` on the request stops it. `ui-open-change` is emitted once for each actual change of visibility, whoever caused it: the controller, the Escape key, a host calling `dialog.close()`, a `<form method="dialog">`, a `closedby="any"` backdrop press. It is not emitted when the element is removed.

### Controlled open intent

```js
dialog.options = { open: false };
dialog.addEventListener('ui-open-request', (event) => {
  dialog.options = { ...dialog.options, open: event.detail.value };   // accept
});
```

When `open` is defined at first attachment the host owns the intent and the controller never changes visibility on its own initiative. Every dismissal and trigger press is a request, `show()` and `hide()` are requests with reason `command`, and nothing happens until you assign a changed `open`. The mode is fixed for the attachment: switching between defined and undefined is refused. The browser still owns actual visibility, so a platform close the controller did not request (a host `close()`, a method-dialog form) is observed and leaves your intent stale. A stale intent does not reopen the dialog: only a changed value does. Assign `open` to match `ui-open-change`.

## Options

Set `.options` (a complete snapshot; omitted fields revert to their defaults) or use the attributes.

| Option | Attribute | Default | Meaning |
| --- | --- | --- | --- |
| `defaultOpen` | `default-open` | `false` | Open at each attachment (uncontrolled). |
| `open` | none | undefined | Controlled intent. Never an attribute. |
| `backdropDismiss` | `backdrop-dismiss` | `false` | A press that starts and ends on the backdrop asks to close. |
| `keyboardDismissDisabled` | `keyboard-dismiss-disabled` | `false` | Escape does nothing. |
| `shouldCloseOnInteractOutside(element)` | none | none | Called once per completed backdrop press with the pointer-up target (the dialog); return `false` to ignore it. |
| `initialFocus` | none | none | An element or a function returning one, called on every open. |
| `restoreFocus` | none | `true` | `true`, `false`, an element, or `({modality, defaultTarget}) => element \| true \| false \| null`. |
| `invoker` | none | none | Restoration target when the dialog is opened without a trigger press or `show(invoker)`. |
| `trigger` | none (use the part) | none | Direct attachment only; the element passes its `trigger` part. |
| `onCancel(event)` | none | none | Called synchronously with the platform's `cancel` event. `preventDefault()` vetoes it where it is cancelable. |
| `onEnter(element)`, `onExit(element)` | none | none | See Presence. |
| `presenceTimeout` | `presence-timeout` | `3000` | Upper bound in milliseconds on any entry or exit wait. `0` disables waiting. |
| `activity` | `activity` | `idle` | `idle`, `loading` or `working`. Host-reported; projected only. |
| `result` | `result` | `none` | `none`, `success`, `error` or `cancelled`. Host-reported; projected only. |

An invalid value throws `TypeError` from `attachDialog()` and from `update()`; through the element the error reaches the `.options` setter and the previous snapshot stays in force. An invalid attribute value is ignored.

## Dismissal

* **Escape.** The controller asks to close with reason `escape`. If you cancel the request the key is consumed and nothing closes. If you do not, the platform runs its own close: you still receive `cancel` and `close`, and `onCancel` can veto the `cancel` (the platform decides how many consecutive vetoes it allows without user activation, so prefer cancelling the request or `keyboardDismissDisabled`). A controlled dialog always consumes the key and waits for you.
* **Backdrop.** With `backdropDismiss`, the same primary-button pointer must be pressed and released on the backdrop (outside the dialog's box). A press that starts or ends inside the box never dismisses.
* **Close part.** Reason `close-button`.
* **Nesting.** Only the topmost open modal handles Escape. A native `popover="auto"` inside the dialog closes first with its own Escape. A child dialog closes alone; the parent stays open and focus returns to the child's own invoker. Closing a parent closes its open child dialogs first, because the platform would otherwise leave an invisible modal child that keeps the page inert.

Dismissal is never blocked by `activity` or by a pending entry.

## Focus

Initial focus is applied once the entry phase ends (immediately when nothing is awaited): `initialFocus`, else a native `autofocus` element, else the first enabled field in `content`, else the first focusable in `content`, else the first focusable in `footer` (never a `close` part), else the platform's own choice. Unusable explicit targets fall through. The target is scrolled into view, so a long dialog shows it.

On close, focus is restored before `ui-open-change`, and only when the dialog still owns it (focus is on the body or inside the dialog, or on the element the platform just restored). The target is the `show(invoker)` argument, else the `invoker` option, else the element that was focused when the dialog opened, else the `trigger` part. A removed, disabled, inert or hidden target is skipped. A host that closes the dialog and moves focus in the same task keeps its destination.

## While open

* The document cannot scroll behind the dialog (`overflow` on `html`, plus `padding-right` only when a scrollbar has width). Your own inline values are restored on close, and a value you change while the dialog is open is kept.
* Everything outside the dialog and its ancestors gets `aria-hidden="true"`, including elements inserted meanwhile, and is restored exactly on close. The platform makes the rest of the page inert in any case.
* Both effects are reference counted per document, so nested and sibling modals compose and closing one does not release the other's.

## Presence

`onEnter(element)` is called when the dialog has opened, `onExit(element)` when it has closed. Return a promise, or start a Web Animation on the dialog, and the controller projects `data-ui-transition="entering"` or `"exiting"` until it settles (a rejection counts as settled; infinite animations are ignored; `presenceTimeout` bounds the wait; `prefers-reduced-motion: reduce` skips the wait). Entry delays only initial focus: the dialog is already open, `ui-open-change` is already delivered and dismissal works. Exit changes nothing about visibility, focus or the page, which are already final. Reopening or removing the element supersedes an old phase, so a late promise cannot affect the new one.

```js
dialog.options = {
  onEnter: (el) => el.animate([{ opacity: 0 }, { opacity: 1 }], 150).finished,
  onExit: (el) => el.animate([{ opacity: 1 }, { opacity: 0 }], 150).finished,
};
```

Native hiding is immediate; to see an exit animation the host's CSS must keep the dialog rendered (for example `transition-behavior: allow-discrete`).

## Public state

| Subject | Projection |
| --- | --- |
| `ui-dialog` | `data-ui-ready` `true` or `false` |
| dialog | `data-ui-state="open"` while open; `data-ui-activity` (`idle`, `loading`, `working`); `data-ui-result` (`none`, `success`, `error`, `cancelled`); `data-ui-transition` (`entering`, `exiting`, absent otherwise) |
| trigger | `aria-expanded`, `aria-controls` |

`activity` and `result` are host input shown for styling; they do not change modality, focus or dismissal. Nothing is written to the trigger's `data-ui-state`.

## Direct attachment

```js
import { attachDialog } from '@keel/design-system/behaviours/dialog';

const handle = attachDialog(dialogElement, {
  trigger: buttonElement,
  backdropDismiss: true,
  onOpenRequest: (request) => request.reason !== 'outside-press', // return false to cancel (uncontrolled only)
  onOpenChange: (open) => console.log(open),
});
handle.show(buttonElement);
handle.open;                         // actual visibility
handle.update({ backdropDismiss: false });
handle.refresh();
handle.destroy();                    // idempotent; closes an open dialog silently
```

The root must be a connected native `<dialog>`, not open non-modally. A second attachment to the same dialog throws. `destroy()` and removing a `ui-dialog` release every listener, observer, timer, scroll lock and hiding, close the dialog without notifying, and restore the attributes and styles the controller wrote only if they still hold its value.

## What sheets and pickers reuse

A drawer, a sheet or a date picker built on a dialog uses the same controller and gets the whole protocol:

* the trigger relationship (`trigger`, `aria-expanded`, `aria-controls`, the trigger as the default invoker);
* the open protocol (`open`/`defaultOpen`, `ui-open-request`/`onOpenRequest`, `ui-open-change`/`onOpenChange`, the `reason` union exported as `OPEN_REASONS`);
* nesting (`isTopmostModal(dialog)` and the shared modal registry, one Escape per topmost modal, descendants closed with their parent, own invoker restored);
* the extension points `initialFocus`, `restoreFocus`, `invoker`, `onEnter`/`onExit` and `shouldCloseOnInteractOutside`.

```js
const drawer = attachDialog(drawerEl, { trigger: openDrawerButton });
const picker = attachDialog(pickerEl, { trigger: pickButton });   // pickerEl may sit inside drawerEl
```

Opening the picker from the drawer, pressing Escape closes only the picker and focus returns to its button; a second Escape closes the drawer and focus returns to the drawer's button.

## Migrating from the earlier dialog

* `controlled` is removed; use `open`. The React `Dialog` keeps its `controlled` and `open` props.
* Dismissals now raise `ui-open-request` first; cancel it to refuse.
* A controlled dialog consumes the Escape key (so `cancel` and `onCancel` are not produced for it).
* The page no longer scrolls behind an open dialog and outside content is `aria-hidden` while it is open.
* Initial focus skips non-rendered or disabled candidates, falls through unusable explicit targets and respects a native `autofocus`.
* `ui-open-change(true)` still follows initial focus when nothing is awaited; with an entry hook or running animation it is delivered first and focus follows the entry phase.
* The element no longer observes `disabled`, `value` or `input-value` (they never had an effect).

## Limits

Touch and pen presses, screen-reader output, physical Safari and iOS, entry and exit animation driven by authored CSS, and the iOS scroll-prevention strategy are not covered by the automated suite.
