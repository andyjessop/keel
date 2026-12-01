# Toast

`ui-toast` is a light-DOM viewport for brief notifications. The host owns the markup and the data. The element owns the queue of visible toasts, their timers, the live announcements, focus recovery and F6 navigation. The contract that defines each behaviour is `docs/implementation/contracts/toast.md`.

## Anatomy

```html
<ui-toast>
  <div data-ui-part="polite"></div>
  <div data-ui-part="urgent"></div>
  <ol data-ui-part="list"></ol>
</ui-toast>
```

The two live regions must exist before the first toast is shown, so that assistive technology is already watching them. The host renders the visible toasts into `list`, as keyed items:

```html
<li data-ui-part="toast" data-ui-key="toast-1">
  <div data-ui-part="content">
    <span data-ui-part="title">Saved</span>
    <span data-ui-part="description">Your changes are in the shared folder.</span>
  </div>
  <button type="button" data-ui-part="action">Undo</button>
  <button type="button" data-ui-part="close">Close</button>
</li>
```

`title` names the item. `description` is optional. `action` and `close` are optional. The controller gives the close control the localised name "Close" unless the host has already set an `aria-label`.

## Using it

```js
const element = document.querySelector('ui-toast');

element.addEventListener('ui-toast-change', ({ detail }) => {
  // detail.toasts: visible toasts, newest first. detail.queued: how many are waiting.
  renderItems(element.querySelector('[data-ui-part="list"]'), detail.toasts);
});
element.addEventListener('ui-action', ({ detail }) => {
  // detail.key: the toast whose action completed. The toast has already closed.
});

element.store.push({ message: 'Saved' });
element.store.push({ message: 'Upload failed', kind: 'error' });        // persists until dismissed
element.store.push({ message: 'Archived', action: { label: 'Undo', run: undo } });
element.store.push({ message: 'Connection lost', urgent: true, duration: Infinity });
```

Use `store.dismiss(id)`, `store.clear()` and `store.activate(id)` to close toasts from the host. Each toast can take an `onClose(reason)` callback, which runs exactly once when the toast leaves the queue, with reason `timeout`, `dismiss`, `action` or `clear`.

## Queue and timing

Three toasts are visible by default. The newest is shown first, and older toasts that do not fit wait behind it. Set the cap before the element connects:

```js
element.options = { maxVisibleToasts: 2 };   // positive integer or Infinity
```

A toast times out after 5000 ms by default. Errors and toasts with an action stay until they are dismissed, unless you give them an explicit `duration`. `duration: Infinity` keeps any toast open. A toast's timer runs only while it is visible, so a waiting toast does not expire before it is shown.

Hovering the region, moving focus into it, and hiding the document each pause every toast. Moving the pointer or focus out, or showing the document again, resumes them with the time that remains. A toast you pause yourself with `store.pause(id, reason, true)` stays paused until every reason is removed.

## Announcements and focus

An ordinary toast is announced politely and an `urgent: true` toast assertively. Each toast is announced once, when it first becomes visible. Adding a toast never moves focus. If the focused toast is removed, focus moves to a neighbouring toast, or back to where focus came from in pointer use. F6 moves between toast regions that have toasts.

## Stores you own

Without `options.store`, the element creates a queue and destroys it when it disconnects. Reconnecting starts a fresh, empty queue. Pass your own store when the queue must outlive the element:

```js
// Package export path is added at integration; the module is src/behaviours/toast.
import { createToastStore } from '@keel/design-system/behaviours/toast';

const store = createToastStore({ maxVisibleToasts: 3 });
element.options = { store };
```

An explicit store belongs to you. The element never destroys it, so call `store.destroy()` yourself. Destroying a store stops its timers without calling any `onClose`.

## Labels

The region is named by a localised count of visible toasts (for example "2 notifications."). Set `label` on the element to replace it. Close labels and the count follow the element's `lang`, from the locale table generated from the pinned React Aria release.
