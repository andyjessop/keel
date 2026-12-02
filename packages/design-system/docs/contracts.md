# Behaviour and adapter contracts

Version 1 is a deliberately narrow native-platform API. Rich composition is not supported. These contracts apply to direct attachment, React, and the corresponding custom element unless stated otherwise.

## Attachment, ownership and cleanup

Import `attachMenu`, `attachPopover`, `attachTabs`, `attachTree`, `attachTooltip`, `attachCombobox` or `attachDialog` from `@keel/design-system/behaviours/<name>`. Pass a connected, complete root and an options snapshot. A second attachment of the same behaviour throws. Destroy before replacing required structural parts; item lists can change in place followed by `refresh()` or `update(options)`.

All handles have `update(completeOptions)`, `refresh()` and idempotent `destroy()`. Updates replace options rather than merging past configurations. Calls through a destroyed handle do not mutate a new attachment. `data-ui-root` is the instance boundary. Nested `data-ui-root` and canonical `ui-*` elements are excluded from an ancestor's part queries. Keep IDs stable and unique within the document. Parts and option values must not use array indices as identity.

The host owns structure, item IDs, text, native item disabled attributes and data. Controllers do not render, clone, portal or move children. They own the attributes listed below, focus and inline positioning mechanics while attached. The combobox additionally updates its display/hidden input values and the dedicated status region's text. Destroy restores attributes only when they still equal the controller's last write. Later host changes win. Geometry styles are restored on close; no theme colours are copied to JavaScript.

React attaches after commit, updates after every commit, and destroys on unmount, without reattaching for callback identity changes. React Strict Mode is tested. React's `useId()` provides SSR-compatible instance IDs; item IDs derive from stable values. Rendered initial attributes remain equivalent to the first controller snapshot. The types exclude arbitrary composition and conflicting owned ARIA/state properties. Do not bypass these types with assertions. Advanced triggers start disabled until enhancement; native form controls remain usable without scripts.

Custom-element modules are **browser-only side-effect imports**. Each exports its class and registers one tag. Loading the same module again is idempotent; attempting to register another implementation for that tag throws. Use one installed version per document. Do not load two separately bundled copies. No registration or element classes appear in React bundles.

An element's `.options` property accepts the corresponding complete controller options. Its callbacks are replaced by DOM events; listen to events rather than putting callbacks in `.options` (dialog `onCancel` remains a callback because cancellation is synchronous). Set structured combobox options after rendering their markup. Properties assigned before upgrade are recovered. Initially an explicit options field wins over an attribute, which wins over a default. Later scalar attribute changes update that field. `disabled`, `value`, and `input-value` are supported where applicable; menu/popover/dialog also read `default-open` at first attachment. Do not use `open` to control native top-layer visibility. Setting `.options` reconciles synchronously when connected and complete. A scoped MutationObserver batches child, label, ID and native-disabled changes; ARIA and geometry writes are not observed. Initial attachment waits for required parts. Disconnect destroys the instance. Reconnect preserves committed uncontrolled tabs/combobox state and clears actual popup visibility; destroy before adoption releases the old document's listeners. A toast viewport destroys its store on disconnect, rather than retaining pending notifications.

## State and events

Presence of `value` at first attachment selects controlled mode. `null` is a controlled empty value; `undefined` selects uncontrolled mode. A combobox's `inputValue` is independently controlled. These modes cannot change during an attachment. Controlled requests never optimistically change committed selection. Returning `false` from a direct/React change callback rejects an uncontrolled change. No response timeout transfers state ownership.

`Request<T, Reason>` contains `{value, reason, originalEvent?}`. `update()` never emits a user request. Element events bubble and are composed:

- `ui-value-request`: cancelable. Tabs detail is a value request; combobox detail also contains `label`. `preventDefault()` rejects an uncontrolled commit. Controlled hosts explicitly supply the accepted snapshot.
- `ui-input-request`: cancelable combobox query request with the reason union below. Value and query are separate fields; one selection can request both.
- `ui-open-change`: non-cancelable `{open: boolean}`, mirroring actual visibility.
- `ui-action`: `{id: string}` for one enabled menu activation.
- `ui-toast-change`: readonly array of the currently visible notifications. The HTML host renders it.

Direct/React `onOpenChange` receives a boolean. Browser dismissal is authoritative; this API does not promise vetoable controlled `open`. Handles expose `show()` and `hide()`. Dialog `show(invoker?)` accepts an explicit element so Safari pointer activation can restore the right focus even when clicking did not focus the button. React dialog/popover expose these methods through `ref`.

## Menu

The narrow version 1 menu has been replaced by the full menu family: sections, separators, links, single and multiple selection channels, submenus with hover intent, long-press and context-menu triggers, load-more and a modal root popup. The consumer documentation, including migration notes from version 1 (B-1 to B-16), is `docs/components/menu.md`; the frozen contract is `docs/implementation/contracts/menu.md`.

## Popover

The version 1 popover has been replaced by the full popover family: placement with flipping and boundaries, arrows, trigger and anchor relationships, modal and non-modal behaviour, scroll and focus-out dismissal, and entering and exiting transitions. The consumer documentation, including migration notes from version 1, is `docs/components/popover.md`; the frozen contract is `docs/implementation/contracts/popover.md`.

## Tooltip

The version 1 tooltip has been replaced by the full tooltip family, built on the popover's trigger relationship: hover and focus delays with a per-document warm-up and cool-down, departure grace between trigger and popup, Escape handling, controlled open, and entering and exiting transitions. The consumer documentation, including migration notes from the first tooltip, is `docs/components/tooltip.md`; the frozen contract is `docs/implementation/contracts/tooltip.md`.

## Tabs

Parts: `list` (the tablist); `tab` parts (native `button` or `a[href]`, inside `list`, with `data-ui-key`, legacy `data-ui-value`); `panel` parts with the same keys; optional `panels` (host grouping) and `indicator`. Options: `value`, `defaultValue`, `activation` (`manual` default), `orientation` (`horizontal` default), `disabled`, `disabledKeys`, `shouldFocusWrap` (default true), `panelMount` (`retained` default or `selected`), `forceMountKeys`; direct callbacks `onValueChange`, `onValueCommit`, `onAction`, `onViewChange`. Events: `ui-value-request` (cancelable), `ui-value-change`, `ui-action` (link tabs), `ui-view-change` (lazy panels). Element: `ui-tabs`.

Owned: list `role`, `aria-orientation`, `data-ui-orientation`; root `data-orientation`, `data-ui-orientation`, `data-ui-state`; tab `role`, `aria-selected`, `aria-controls`, `aria-disabled`, `tabindex`, `data-ui-state`, `data-active`, `data-label` (normalised text, used by CSS to reserve the selected font-weight width); panel `role`, `aria-labelledby`, `hidden`, `inert`, `tabindex`, `data-ui-transition`; generated ids when missing. Selected tabs use the strong font weight; an invisible bold copy of `data-label` reserves its width.

Exactly one eligible tab is sequentially focusable. Arrows follow orientation and direction; Home and End go to the ends; typing moves focus. Manual activation selects on Enter, Space or a click; automatic activation selects as focus moves. Controlled hosts accept a request by assigning `value`. A disabled tab can be selected but not activated. Invalid uncontrolled values choose the first eligible tab; invalid controlled values show no panel. Retained panels are hidden and inert; lazy panels are mounted by the host when `ui-view-change` asks and acknowledged with `refresh({viewRevision})`. Exiting panels stay visible and inert until their animations finish.

The full contract is `docs/implementation/contracts/tabs.md`; consumer documentation is `docs/components/tabs.md`.

## Combobox

The narrow version 1 combobox (host-supplied options, single value, no sections) has been replaced by the full combobox family, built on the listbox collection: sections, single and multiple selection, custom values, menu triggers, loading and load-more, announcements, form submission and validation through the form family. The consumer documentation, including migration notes from the narrow combobox, is `docs/components/combobox.md`; the frozen contract is `docs/implementation/contracts/combobox.md`.

## Tree

The version 1 tree (controlled `expandedIds` and `selectedId`, `data-ui-value` items) has been replaced by the full tree family on `UiElement`: keyed rows (`data-ui-key`), sections and headers, single and multiple selection with replace and toggle behaviour, row and child focus modes, typeahead, lazy and per-branch load-more, drag-and-drop reparenting through drop-zone, and virtualised rendering through the virtualizer. The consumer documentation, including migration notes, is `docs/components/tree.md`; the contract is `docs/implementation/contracts/tree.md`. Navigation trees built on it are `docs/components/navigation-tree.md`.

## Dialog and drawer

The version 1 dialog has been replaced by the full modal family (`attachDialog`, `ui-dialog`): a native `<dialog>` with focus containment, Escape and backdrop dismissal, scroll locking, focus restoration and entering and exiting transitions. The consumer documentation is `docs/components/modal.md` and the contract is `docs/implementation/contracts/modal.md`. Edge-anchored sheets with swipe dismissal and snap points, which replace the version 1 `Drawer`, are the sheet family: `docs/components/sheet.md`.

## Toast

The version 1 toast store and viewport have been replaced by the full toast family on `UiElement`: `createToastStore` queues notifications (three visible by default, newest first), timers start when a toast is admitted and pause by reason, persistent host `polite` and `urgent` parts carry the announcements, F6 moves between toast regions, and focus is recovered when the focused toast closes. `ui-toast` owns its store and destroys it on disconnect. The consumer documentation is `docs/components/toast.md`; the contract is `docs/implementation/contracts/toast.md`.

## Positioning and CSS

The version 1 positioning fallback (`src/internal/position.ts`) has been removed. Popup placement, flipping, shifting, constraint, arrows and anchors belong to the popover family, which every popup-owning family composes; see `docs/components/popover.md`. Positions are functional geometry written only where a family contract lists the property, and no theme colours are copied to JavaScript. All top layers stay in their original DOM ancestry. Chromium, Firefox and WebKit are covered by the browser tests; physical Safari/iOS and assistive-technology checks are not implied.
