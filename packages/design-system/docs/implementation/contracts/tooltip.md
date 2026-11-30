# Tooltip contract

Status: **DRAFT, revision 0. Not frozen.** Written by the tooltip worker for orchestrator review under D-021. Nothing here is approved until the orchestrator freezes it. Every proposal that changes a behavioural guarantee, adds a shared-service interface or removes a source capability is labelled `P-nn` (proposed difference) or `C-nn` (contract issue) and is collected in sections 10 and 11. Differences that follow directly from the source or from an existing Keel decision are labelled `SD-nn` and listed in section 10. Breaking changes from the legacy Keel tooltip are labelled `B-nn`. The worker cannot approve its own omissions.

## 1. Identity and authority

| Field | Value |
| --- | --- |
| Family ID | `tooltip` |
| Public name | Tooltip |
| Tag | `ui-tooltip` (unchanged) |
| Owned parts | `TooltipTrigger` (the `ui-tooltip` root with its `trigger` part, which carries the interaction listeners) and `Tooltip` (the `popup` part, plus the optional `arrow` part that the composed popover positions) |
| Contract revision | 0 (draft). Hash: not yet computed (`assignments-tooltip.json` has `sha256: null`, state `drafting`) |
| Shared rules | `docs/component-kit/contracts/shared-rules.md`, sha256 `4874624c65ca62a4783b2df62c514961f18124983c8c43246802ee78dd401851` (verified against the working tree) |
| Conventions | `packages/design-system/docs/implementation/conventions.md`, revision 1, sha256 `87e11f8ff61ab3304fcd2e805399413e4bcfe5b2a83ff5ad3ee9cd3a1934f010` (verified) |
| Browser contract | `docs/component-kit/contracts/browser-tests.md`, sha256 `f58627c7a064cddb5e73d2c8c163a416bdd227a42198a71206a4b0dfcd167149` (verified) |
| Brief | `docs/component-kit/components/tooltip.md`, sha256 `19dd7aebb2e9a9d585185ee4cae0c511b6a20df7e714d1287fc462949ae5b915` (verified) |
| Keel base commit | `170f29e6287c488d413230ff3893eb059d9b46b5` (worktree `HEAD` verified), branch `comp/tooltip` |
| Adobe source commit | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source symbols | `Tooltip`, `TooltipContext`, `TooltipProps`, `TooltipRenderProps`, `TooltipTrigger`, `TooltipTriggerComponentProps`, `TooltipTriggerStateContext`, and the closure in section 3.2 |
| Source links | [Tooltip.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Tooltip.tsx), [useTooltipTriggerState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/tooltip/useTooltipTriggerState.ts), [useTooltipTrigger.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/tooltip/useTooltipTrigger.ts), [useTooltip.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/tooltip/useTooltip.ts) |
| Audit sections | `reference/react-aria-audit.md` "### Tooltip" |
| Dependencies | `popover` (integrated, frozen revision 1, `PopoverOptions.triggerAttributes` D-050, `triggerAction: "none"`). Shared services consumed through their public interfaces: `controller.ts`, `machine.ts`, `scope.ts`, `events.ts`, `state.ts`, `overlay.ts` (K14, K15), `modality.ts` (K04), `presence.ts` (K24, through the popover), `elements/base.ts`. Hover transit (`hover.ts`, K03) is **not** consumed (P-12). One new shared service is requested (C-01). |
| Capabilities | K03 hover intent and departure grace, K04 focus observation and modality, K07 controlled and uncontrolled value channels (open intent), K12 naming and descriptions (the `aria-describedby` relationship), K14 popup visibility, K15 positioning, K24 presence, K28 DOM upgrade cleanup and reconnection, K29 public state projection. The identifiers and names are from `reference/capability-catalogue.json`. |
| Implementation level | 3, native enhancement: native `popover="manual"` visibility, native focusable trigger, added behaviour in flat machines. There is no level 1 or 2 variant: hover intent, delay and warm-up cannot be declared in HTML, and a bare `popover` attribute with `popovertarget` is a click popover, not a tooltip. The native `title` attribute is the only no-JavaScript alternative and is out of scope. |

### Source evidence note

The API slice (`slices/tooltip.json`) has 30 records and 245 field rows. 152 of the field rows belong to `TooltipProps`; 74 of those are inherited DOM and event-handler members. I fetched the four pinned source files listed above from the pinned commit and based every statement about source behaviour on them (the slice carries declarations and defaults but no hook behaviour: hover rules, focus-visible gating, press closing, Escape, the warm-up service and cool-down are only in the hook and state sources). The orchestrator should confirm that is acceptable evidence (C-07).

I ran no experiments for this draft. The engine facts the design relies on come from the frozen popover and modal contracts (measured there, in three engines) and are marked **(measured elsewhere)**. Facts that nobody has measured are listed as unverified assumptions U-1 to U-5 at the end of this section; the implementer must verify each in three engines and return a contract issue, rather than weaken a requirement, if one is wrong.

Measured elsewhere (popover contract section 1, modal contract N-4 and N-5):

1. `toggle` events coalesce: `hidePopover(); showPopover()` in one task produces one `open>open` toggle. Handlers read actual visibility, never `newState`.
2. `beforetoggle` with `newState: "open"` is cancelable; `showPopover()` then returns without opening.
3. `preventDefault()` on the Escape `keydown`, dispatched at the document, stops native dismissal and the `cancel` of a modal dialog in all three engines. A `popover="manual"` popup never reacts to Escape natively.
4. Removing an open popup from the document fires no `beforetoggle` or `toggle`.
5. In Playwright WebKit, buttons are not in the Tab order and a pointer press does not focus a button unless it has a `tabindex` (D-017, D-043). Keyboard cases in this family use a button that carries `tabindex="0"` and reach it with Tab from a preceding text input.

Unverified assumptions (to be proved by the cases named, or returned as contract issues):

* **U-1.** Per the Pointer Events specification, `pointerenter` is dispatched before the `pointermove` that caused it, so a real mouse movement onto the trigger yields `pointerenter` and then at least one `pointermove`. The hover gate in section 5.3 depends on it. Cases TOOLTIP-109.
* **U-2.** An engine that re-evaluates hover after layout (a popup closing, an overlay disappearing) dispatches `pointerenter` but no `pointermove`. This is what the source's modality guard defends against; it cannot be generated as trusted input, so TOOLTIP-109 simulates it and labels it as a simulation.
* **U-3.** A manual popover shown from inside a modal `<dialog>`'s DOM subtree is not inert and receives pointer events. TOOLTIP-005 dialog cases.
* **U-4.** `pointerleave` is dispatched on a hovered popup that becomes `display: none`, at most once, and a stray `pointerleave` with no matching enter is harmless because the machine records flags idempotently. TOOLTIP-004.
* **U-5.** Playwright's `hasTouch` context option generates trusted touch input in Chromium and WebKit; whether Firefox honours it is not known. TOOLTIP-003 asserts the same outcome in every engine and labels the trusted-touch cases by engine (G-02).

## 2. Public anatomy

### 2.1 Enhanced markup

```html
<ui-tooltip>
  <button type="button" data-ui-part="trigger">Copy</button>
  <div id="copy-tip" data-ui-part="popup">Copy the reference
    <canvas data-ui-part="arrow" width="8" height="8"></canvas>
  </div>
</ui-tooltip>
```

| Part | Selector | Cardinality | Requirements | Missing or duplicate |
| --- | --- | --- | --- | --- |
| Root | `ui-tooltip`, or any connected element passed to `attachTooltip` | exactly one | Carries `data-ui-root="tooltip"` while attached. | Not connected: direct attachment throws `attachtooltip requires a connected root`. A second attachment throws `tooltip is already attached`. |
| Trigger | `[data-ui-part="trigger"]` | exactly one | Any element that can receive keyboard focus and pointer events: a native `<button>`, `<a href>`, `<input>`, or any element with a `tabindex` (the existing `Instant` is a `<time tabindex="0">`). The controller does not require a native button because it never uses `popovertarget`. Keyboard users need it to be focusable; the controller does not diagnose an unfocusable trigger (the host owns that, as it owns the trigger's accessible name). | None: the element waits and stays `data-ui-ready="false"` without reporting an error (a late part is legal). Direct attachment throws `Expected one trigger part in …, found 0`. Duplicate: throws `…, found 2`; the element reports it and stays unready. |
| Popup | `[data-ui-part="popup"]` | exactly one | Text-only content (section 5.7). It gets `role="tooltip"` and `popover="manual"` from the controller. It needs an `id`: the host's stable `id` is used; if there is none, the controller generates `ui-tooltip-<n>` with `generateId` (conventions section 3) through `life.attr`, so destroy removes it (B-08). | Missing: as trigger. Duplicate: throws; the element reports it and stays unready. |
| Arrow | `[data-ui-part="arrow"]` | zero or one | A descendant of the popup, non-interactive, content host-owned. Geometry is the popover's (section 5.8). | Duplicate: throws `Expected at most one arrow part in …`. An arrow outside the popup throws `The arrow part must be inside the popup part`. |
| Content | anything else inside the popup | text and inline phrasing | **No focusable content.** A descendant matching `a[href], area[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable]:not([contenteditable="false"]), [tabindex]` makes attachment throw `Tooltip content must be non-interactive text`. Static selector, not layout: a hidden popup has no layout, so `tabbables()` cannot be used. | The element reports the error and stays unready. |

Nested instances. A `ui-tooltip`, or any element with `data-ui-root`, inside the popup is a separate instance, but a nested tooltip inside a tooltip's popup would contain a focusable trigger and is therefore rejected by the content rule. A tooltip inside another family's popup (a `ui-popover` popup, a dialog) is legal and independent: part queries use `part()`/`optionalPart()` from `controller.ts`, so each root claims only its own parts.

The required structural identities (what `UiElement` compares to decide on reattachment) are `[trigger, popup, arrow-or-null, hasFocusableContent]`. A change reattaches, which makes the focusable-content rule apply to a popup that gains a focusable descendant after attachment (the reattachment throws, the element reports it and returns to unready; removing the descendant recovers).

### 2.2 Module imports and registration

| Import | Effect |
| --- | --- |
| `@keel/design-system/elements/tooltip` | Side-effect import. Exports `TooltipElement`, registers `ui-tooltip` once. Importing again is a no-op. A different class for `ui-tooltip` throws (`register()` in `base.ts`). Imports nothing that touches React, Redux or CSS. The element is rewritten on `UiElement` from `elements/base.ts`; the legacy `elements/lifecycle` and `elements/register` helpers are no longer used. |
| `@keel/design-system/behaviours/tooltip` | No registration, no top-level `window`/`document`/`HTMLElement`. Exports `attachTooltip`, `TooltipOptions`, `TooltipHandle`, `TooltipOpenRequest`, `TooltipOpenReason`, `TooltipTrigger` (the `'hover' \| 'focus'` type) and the constants `DEFAULT_DELAY`, `DEFAULT_CLOSE_DELAY`. |

The package `exports` entries already exist for both paths. The browser suite imports `/build/elements/tooltip.js` (entry) and `/build/behaviours/tooltip.js`.

### 2.3 Plain-JavaScript initialisation

Element, uncontrolled, with structured options (set before or after connection; both work):

```js
import '@keel/design-system/elements/tooltip';

const tooltip = document.querySelector('ui-tooltip');
tooltip.options = { delay: 300, closeDelay: 150, placement: 'top', offset: 8 };
tooltip.addEventListener('ui-open-change', (event) => console.log('visible:', event.detail.open));
tooltip.show(); // immediate, no delay
```

Element, controlled open intent (the host owns "should it be shown"; the browser still owns "is it shown"):

```js
tooltip.options = { open: false };
tooltip.addEventListener('ui-open-request', (event) => {
  // event.detail: { value, reason, originalEvent? }. Reasons: hover, focus, leave, blur, press, escape, scroll, command.
  tooltip.options = { ...tooltip.options, open: event.detail.value };
});
tooltip.addEventListener('ui-open-change', (event) => {
  // The tooltip can still close without a request (anchor lost, a script hid the popup, disabled).
  if (event.detail.open !== tooltip.options.open) tooltip.options = { ...tooltip.options, open: event.detail.open };
});
```

Direct attachment (same controller, callbacks instead of DOM events):

```js
import { attachTooltip } from '@keel/design-system/behaviours/tooltip';

const handle = attachTooltip(root, {
  delay: 300,
  trigger: 'focus',
  shouldCloseOnPress: false,
  onOpenRequest: (request) => request.reason !== 'hover', // return false to cancel (uncontrolled only)
  onOpenChange: (open) => console.log(open),
});
handle.show();
handle.update({ delay: 100 }); // a complete snapshot: everything not listed reverts to its default
handle.refresh();
handle.destroy();              // idempotent
```

## 3. API mapping

### 3.1 Keel options

`TooltipOptions` is one complete snapshot. `update()` and `.options` replace it; an omitted field reverts to its default. Legacy options are marked **L**, new ones **N**. "Token" defaults come from the composed popover and resolve `--ui-popup-gap` and `--ui-popup-viewport-padding` on the popup, falling back to the stated number (the unstyled suite always sees the fallback).

| Option | Attribute (on `ui-tooltip`) | Type and allowed values | Default | Initial, update and reset semantics | Owner and reflection | Requirements |
| --- | --- | --- | --- | --- | --- | --- |
| `disabled` L | `disabled` (presence; `disabled="false"` is still disabled) | boolean | `false` | Maps `isDisabled`. Disabled ignores hover, focus and press, cancels any pending open, closes a visible tooltip at once without a request, and vetoes `show()` and a controlled `open: true` (P-03). Re-enabling does not reopen anything: only a new interaction does. Projected as the `disabled` token on the root. The trigger's own native `disabled` is neither read nor written. | Tooltip controller | 002, 108 |
| `delay` N | `delay` | finite number ≥ 0, milliseconds | `500` (P-01) | Maps `delay`. Time between a qualifying hover starting and the open request. `0` opens on the hover event. Read when a timer is armed; changing it does not rearm a pending timer. | Controller | 001, 104 |
| `closeDelay` N | `close-delay` | finite number ≥ 0, milliseconds | `100` (P-01) | Maps `closeDelay`. Departure grace: time between the last qualifying hover or focus ending by pointer departure and the close request. `0` closes on the leave event. A blur closes at once regardless (P-04). | Controller | 001, 004, 104 |
| `hoverDelay` L | none (options-only, as before) | as `delay` | none | Deprecated alias of `delay`. `delay ?? hoverDelay ?? 500`. | Controller | 101 |
| `leaveDelay` L | none | as `closeDelay` | none | Deprecated alias of `closeDelay`. `closeDelay ?? leaveDelay ?? 100`. | Controller | 101 |
| `trigger` N | `trigger` | `hover`, `focus` | `hover` | Maps `trigger`. `hover`: keyboard focus and qualifying pointer hover both open. `focus`: only keyboard focus opens; hover on the trigger and on the popup is ignored (source behaviour). An invalid attribute value is ignored. | Controller | 002, 104 |
| `shouldCloseOnPress` N | none (a default-true boolean has no presence form) | boolean | `true` | Maps `shouldCloseOnPress`. `true`: a `pointerdown` or any `keydown` on the trigger closes the tooltip or cancels a pending open, and suppresses it until the initiating hover and focus end. | Controller | 002 |
| `warmup` N | none | boolean | `true` | Joins the per-document warm-up service (section 6.4). `false` opts this tooltip out: it neither warms others nor yields to them, and always waits its own `delay`. Ignored (treated as `false`) in controlled mode. | Controller | 009 |
| `open` N | none. Never an attribute | boolean or `undefined` | `undefined` | Maps `isOpen`. Defined at first attachment selects controlled open intent (section 4). Fixed per attachment: an `update()` that switches mode is rejected. | Host owns intent; the browser owns visibility | 102 |
| `defaultOpen` N | `default-open` (presence) | boolean | `false` | Maps `defaultOpen`. Applied once per attachment, including reattachment after reconnect. Ignored when `open` is defined. The tooltip then stays open until Escape, a press, scroll, `hide()`, `disabled`, another tooltip yielding it, or a hover or focus that begins and ends. Never applied by `update()`. | Controller | 103 |
| `onOpenChange` L | n/a (element: `ui-open-change`) | `(open: boolean) => void` | none | Notification of actual visibility, delivered by the popover on the platform `toggle` task (coalesced). Direct attachment only. | Host | 102, 107 |
| `onOpenRequest` N | n/a (element: `ui-open-request`) | `(request: TooltipOpenRequest) => boolean \| void` | none | Direct attachment: returning `false` cancels (uncontrolled only). Element: the cancelable event. | Host | 102 |
| `placement` N | `placement` | one of the 22 `Placement` strings | unset | Maps `placement`. When defined it replaces `side` and `align`. Invalid value: direct attachment throws `TypeError`; an invalid attribute value is ignored. | Popover | 010, 104 |
| `side` L | none | `top`, `bottom`, `left`, `right` | `bottom` (P-02) | Legacy requested side. Ignored when `placement` is defined. | Popover | 010, 101 |
| `align` L | none | `start`, `center`, `end` | `start` (P-02) | Legacy logical alignment. Ignored when `placement` is defined. | Popover | 010, 101 |
| `offset` N | `offset` | finite number, CSS px, negative allowed | token `--ui-popup-gap`, fallback 6 (SD-15) | Maps `offset` (main-axis gap). | Popover | 010 |
| `crossOffset` N | `cross-offset` | finite number, CSS px | `0` | Maps `crossOffset`; same sign for every alignment (D-031). | Popover | 010 |
| `containerPadding` N | `container-padding` | finite number ≥ 0, CSS px | token `--ui-popup-viewport-padding`, fallback 8 (SD-15) | Maps `containerPadding`. | Popover | 010 |
| `shouldFlip` N | none | boolean | `true` | Maps `shouldFlip`. | Popover | 010 |
| `arrowBoundaryOffset` N | `arrow-boundary-offset` | finite number ≥ 0, CSS px | `0` | Maps `arrowBoundaryOffset`. | Popover | 010 |
| `anchor` N | none | `HTMLElement` or `null` | `null`: the trigger part | Maps `triggerRef`: the element the popup is placed against. | Popover | 010 |

Validation. A direct `attachTooltip()` or `update()` with an invalid value throws `TypeError` naming the option, and an invalid `update()` leaves state unchanged (the machine rejects before commit). Invalid means: a string outside its enumeration; a non-finite number or a negative `delay`, `closeDelay`, `hoverDelay`, `leaveDelay`, `containerPadding` or `arrowBoundaryOffset`; a non-boolean for a boolean option; a non-function for a callback; `anchor` that is neither an element nor `null`. Through the element, an out-of-range enumerated or numeric attribute is ignored (treated as absent); an invalid property on `.options` throws from the setter and leaves the previous snapshot in force (D-038). The legacy controller accepted any value silently; this is B-10. Tooltip validates its own fields so the message names the tooltip option; the geometry values it forwards are therefore always valid for the composed popover.

### 3.2 Source member mapping

Source slice `slices/tooltip.json`: 30 records, 245 field rows. Dispositions: `implement`, `native` (native equivalent), `derived` (a Keel output replaces the input), `integration-deferred`, `appearance-deferred`, `compat-difference` (needs an `SD`/`P` entry), `not-adopted` (with reason). Classes follow `contract-compilation.md`: behaviour, native-platform, host-rendering, framework-integration, appearance, compatibility, internal-extension.

#### Behavioural members

| Source member | Source behaviour and default | Class | Keel surface | Disposition and rule | Requirements |
| --- | --- | --- | --- | --- | --- |
| `TooltipTrigger` (Tooltip.tsx:143) | Wraps trigger and tooltip; provides state and trigger props through context | behaviour | `ui-tooltip` element and `attachTooltip` | implement. The root owns both parts; the trigger part carries the listeners. | all |
| `Tooltip` (Tooltip.tsx:164) | Renders the overlay when open or exiting, positions it, adds hover on the tooltip itself | behaviour | the `popup` part and its listeners | implement. | 004, 010 |
| `TooltipTriggerComponentProps.children` | the trigger and the tooltip | host-rendering | markup | native. Parts in the root. | 011 |
| `TooltipTriggerProps.isDisabled` (3031) | Disables hover and focus handling, independent of the trigger | behaviour | `disabled` | implement, difference SD-06 / P-03 (also vetoes commands). | 002 |
| `TooltipTriggerProps.delay` (3943), default 1500 | Hover delay before opening, skipped while warm | behaviour | `delay`, alias `hoverDelay` | implement; default 500 (P-01). | 001 |
| `TooltipTriggerProps.closeDelay` (3944), default 500 | Grace before closing after hover ends; also floors the cool-down | behaviour | `closeDelay`, alias `leaveDelay` | implement; default 100 (P-01). The cool-down stays `max(500, closeDelay)`. | 001, 004, 009 |
| `TooltipTriggerProps.trigger` (3945), default `'hover'` | `focus` ignores trigger hover | behaviour | `trigger` | implement. | 002 |
| `TooltipTriggerProps.shouldCloseOnPress` (3946), default `true` | pointerdown or any keydown on the trigger closes immediately and clears hover and focus flags | behaviour | `shouldCloseOnPress` | implement; the source's flag reset is the `suppressed` state with held initiators (section 6.1). | 002 |
| `OverlayTriggerProps.isOpen` (stately 2045), `PositionProps.isOpen` (3934), `TooltipProps.isOpen` (useTooltip 5493) | Controlled open state; on `Tooltip` itself it makes the tooltip use local state independent of the trigger | behaviour | `open` | implement with the D-018 mapping (section 4): host intent plus `ui-open-request`, observed `ui-open-change`. Recorded difference SD-05. | 102 |
| `OverlayTriggerProps.defaultOpen` (2046) | Uncontrolled initial open | behaviour | `defaultOpen` / `default-open` | implement (section 3.1). | 103 |
| `OverlayTriggerProps.onOpenChange` (2047) | Called when the open state changes | behaviour | `ui-open-change`, `onOpenChange`; plus `ui-open-request` | implement. The source calls it for intent; Keel splits intent (request) from visibility (change), D-018. | 102, 107 |
| `TooltipTriggerState.isOpen` (3947) | Whether the tooltip shows | behaviour | popup `:popover-open`; root `data-ui-state` token `open` | native readout. No `open` property is added. | 108 |
| `TooltipTriggerState.shouldSkipAnimation` (3948) | True while the global warm-up is active, so swaps skip animation | behaviour | the popover's `skipAnimation` option, driven per transition by the warm-up state | derived. No public readout: the observable is the absence of `data-ui-transition` on the popup (SD-17). | 105 |
| `TooltipTriggerState.open(immediate?)` (3949) | Without `immediate`: opens after the delay, subject to warm-up. With: opens now | behaviour | `show()` (the immediate form); the delayed form is hover intent | implement. | 103 |
| `TooltipTriggerState.close(immediate?)` (3950) | Hides, after `closeDelay` unless `immediate` | behaviour | `hide()` (the immediate form); the delayed form is departure | implement. | 103 |
| `TooltipProps.placement` (3932), default `'top'` | Placement against the trigger | behaviour | `placement`; legacy `side`, `align` | implement; default `bottom start` (P-02, SD-14). | 010 |
| `PositionProps.containerPadding` (2029), default 12 | Padding to the container | behaviour | `containerPadding` | implement; token default 8 (SD-15). | 010 |
| `PositionProps.offset` (3933), default 0 | Main-axis gap | behaviour | `offset` | implement; token default 6 (SD-15). | 010 |
| `PositionProps.crossOffset` (2030), default 0 | Cross-axis offset | behaviour | `crossOffset` | implement. | 010 |
| `PositionProps.shouldFlip` (2031), default `true` | Flip when there is no room | behaviour | `shouldFlip` | implement. | 010 |
| `AriaPositionProps.arrowBoundaryOffset` (2037), default 0 | Minimum distance of the arrow's edge from the popup's edge | behaviour | `arrowBoundaryOffset` | implement. | 010 |
| `TooltipProps.triggerRef` (3928) | The element the tooltip positions itself against; automatic inside `TooltipTrigger`, required standalone | behaviour | `anchor` | implement. | 010 |
| `TooltipRenderProps.placement` (3938) | Resolved side as `data-placement` | behaviour | `data-ui-placement` on the popup (and arrow) while open | derived (the popover's projection; SD-16). | 108, 010 |
| `TooltipRenderProps.isEntering` (3939), `isExiting` (3940) | Presence phase as `data-entering`, `data-exiting` | behaviour | `data-ui-transition` `entering`/`exiting` on the popup | derived (the popover's presence). | 105 |
| `TooltipRenderProps.state` (3941) | The state object | host-rendering | `ui-open-change`, `data-ui-state` | derived. | 108 |
| `TooltipProps.isEntering` (3929), `isExiting` (3930) as inputs | Force the presence state | behaviour | none | not-adopted: Keel derives the phase from running animations (the popover's rule); a host cannot force it. SD-17. | 105 |
| `AriaPositionProps.onClose` (5412) | The overlay asks to close when its anchor scrolls away | behaviour | `ui-open-request` reason `scroll`; anchor lost closes without a request | implement (section 5.6). | 106 |
| `AriaPositionProps.arrowSize` (5408) | Cross size of the arrow | internal-extension | none | derived: the popover measures the arrow part. | 010 |
| `AriaPositionProps.targetRef`, `overlayRef`, `arrowRef` (5409 to 5411) | Refs to the three elements | framework-integration | the `trigger`, `popup` and `arrow` parts | native. | 010 |
| `AriaPositionProps.boundaryElement` (2032), `scrollRef` (2034), `shouldUpdatePosition` (2035), `maxHeight` (2036), `getTargetRect` (2038) | Not part of `TooltipProps`: `TooltipInner` calls `useOverlayPosition` with a fixed argument set that omits them | behaviour | none | not-adopted: Tooltip does not expose them in the source, and a text-only tooltip has nothing to scroll or constrain. The composed popover offers them if a later contract wants them (no cost to add). | 010 |
| `OverlayTriggerProps.type` (react-aria 5413) | Which overlay type the trigger opens | behaviour | none | not-adopted: the tooltip role is fixed. | 108 |
| `useTooltipTrigger`: hover start, modality guard | Opens on hover only when the last interaction modality is `pointer` | behaviour | hover gate Q (section 6.2) | implement with a local `pointermove` rule because `modality.ts` does not record pointer movement (MN-04 declined). P-07. | 109 |
| `useTooltipTrigger`: focus, `isFocusVisible()` | Opens on focus only when the focus is keyboard-visible | behaviour | focus qualifies when `modality() !== 'pointer'` | implement. B-03. | 109, 001 |
| `useTooltipTrigger`: blur | Closes immediately and clears the flags | behaviour | `FOCUS_LEAVE` | implement; the tooltip stays while the pointer still hovers (SD-03, P-04). | 001 |
| `useTooltipTrigger`: press start (`onPointerDown`, `onKeyDown`) | Clears flags and closes immediately | behaviour | `PRESS` | implement. B-04. | 002 |
| `useTooltipTrigger`: document Escape while open | `stopPropagation()` and `close(true)` | behaviour | `ESCAPE` | implement, and also `preventDefault()` (SD-07), with suppression. | 005 |
| `useTooltipTrigger`: `aria-describedby = open ? id : undefined` | The trigger references the tooltip only while it is open | behaviour | the token is present for the whole attachment | implement, SD-02 / P-05 (the legacy behaviour, and what lets assistive technology read the description on focus). | 006 |
| `useTooltip`: `role: 'tooltip'`, hover on the tooltip opens and keeps it | The tooltip itself is hoverable | behaviour | `role="tooltip"` on the popup; popup hover is a `HOVER_ENTER` on `popup` | implement. | 004 |
| `useTooltipTriggerState`: single open tooltip, global warm-up, cool-down `max(500, closeDelay)` | Module-level registry and timers | behaviour | per-document service `src/internal/warmup.ts` | implement through C-01, per document, explicit and opt-out. SD-08. | 009 |
| `useTooltipTriggerState`: `closeTimeout` pending then `open()` | Shows at once when a close is pending | behaviour | `HOVER_ENTER`/`FOCUS_ENTER` in `leaving` returns to `open` | implement. | 004 |
| `OverlayContainer`, `UNSTABLE_portalContainer` (3931), `UNSAFE_PortalProvider` (4751), `PortalProviderProps.children` (4752) | Portal the overlay to `document.body` or a container | framework-integration | none | not-adopted: Keel does not portal; the popup stays a DOM descendant of the root, in the top layer. | 010 |

#### Render, framework and type-only members

| Source member | Class | Disposition |
| --- | --- | --- |
| `TooltipProps.className` (3927), `style` (3936), `RenderProps.className`/`style`/`children`/`render` (4446 to 4449), `DOMRenderProps.render`, `StyleRenderProps`, `ChildrenOrFunction`, `ClassNameOrFunction`, `StyleOrFunction`, `DOMRenderFunction`, `RenderProps` | host-rendering | not-adopted. The host writes its own markup, `class` and `style`; the controller writes only the properties in section 5.8. No render-prop function exists. |
| `TooltipContext`, `TooltipTriggerStateContext`, `ContextValue` | framework-integration | not-adopted. The `ui-tooltip` element is the provider. |
| `Placement`, `PlacementAxis`, `Axis` | behaviour (types) | `Placement` and `PLACEMENTS` come from the popover family (re-exported from `overlay.ts`); `PlacementAxis` is the four `data-ui-placement` values. |
| `TooltipProps.children` (3935) | host-rendering | native markup. |

#### Native attribute groups (inherited DOM members)

Every inherited DOM member of `TooltipProps` falls in exactly one group; none has behaviour in the tooltip, and none is mapped to an option.

| Group | Members (slice field ids) | Rule |
| --- | --- | --- |
| G1 labelling | `aria-label` (21), `aria-labelledby` (22), `aria-describedby` (23), `aria-details` (24) | Native attributes on the popup, host-owned, never read or written by the controller. (The trigger's `aria-describedby` is the controller's relationship, section 5.7.) |
| G2 global attributes | `dir` (39), `lang` (40), `hidden` (41), `inert` (42), `translate` (43), `suppressHydrationWarning` (44, React only) | Native attributes on the popup, host-owned. `dir` on the anchor or an ancestor is read by the positioning service for logical alignment. A host-set `hidden` or `inert` makes the popup unusable; the controller does not diagnose it. `suppressHydrationWarning` is not applicable. |
| G3 DOM event handlers | `onClick` to `onTransitionStartCapture` (478 to 541, 64 members) | React synthetic handler props. Not applicable; hosts use `addEventListener` on the popup or the trigger. |
| G4 React and prototype members | `type`, `props`, `key` (0 to 2, 29, 30), `toString`, `valueOf`, `toLocaleString`, `length` (3 to 5, 2654, 4451, 4452) | React element shape and `String`/`Number` prototype members that the slice extractor swept in. Not API. |

### 3.3 Commands, events and readouts

| Surface | Contract |
| --- | --- |
| `show(invoker?)` | Handle and element. The immediate form of the source's `open(true)`: opens now, with no delay and no warm-up wait, and no initiating hover or focus. Uncontrolled: acts directly, no `ui-open-request`. Controlled: emits `ui-open-request` `{value: true, reason: 'command'}` and changes nothing until the host accepts. Rejected while `disabled` and while not attached. A tooltip opened this way closes through the normal exits (section 3.1 `defaultOpen`). The argument is accepted for the shared `Visibility` shape and ignored. |
| `hide()` | Mirror of `show()`: the immediate form of `close(true)`. Does not suppress. |
| `update(options)` | Complete snapshot; never emits `ui-open-request`; emits `ui-open-change` only if actual visibility changes (for example `disabled` closing an open tooltip, or a controlled `open` change). Throws `TypeError` and changes nothing on an invalid snapshot or a control-mode change. |
| `refresh()` | Reconciles ordinary DOM changes: re-asserts the `aria-describedby` token and `role`, picks up a changed popup `id`, re-checks the focusable-content rule (throws the same error as attachment; the attachment keeps working), re-samples native visibility, repositions if open. Emits nothing unless visibility changed. |
| `destroy()` | Idempotent. Closes an open popup silently (no `ui-open-change`), cancels timers, leaves the warm-up service, restores owned writes (section 5.9). |
| `ui-open-request` | Cancelable, bubbles, composed, dispatched from the root. `detail: { value: boolean, reason: TooltipOpenReason, originalEvent?: Event }`. Reasons: opening `hover` (after the delay), `focus`; closing `leave` (after the grace), `blur`, `press`, `escape`, `scroll`; either way `command` (controlled `show()`/`hide()`). `originalEvent` is the DOM event that started the interaction (the `pointerenter` of the hover, the `pointerleave` of a departure, the key or pointer event of a press, focus or blur, the Escape `keydown`, the `scroll` event); absent for `command`. New reason names need C-02. **Not requests** (no `ui-open-request`): `disabled`, yielding to another tooltip, an anchor that was lost, and a popup closed by a script; those are observed. |
| `ui-open-change` | Non-cancelable, bubbles, composed. `detail: { open: boolean }`. Emitted once per actual visibility transition, on the platform `toggle` task (the popover's notification; coalesced). Not emitted on destroy or disconnect. |
| Event order for a user opening | `ui-open-request {true, 'hover'|'focus'}`, then native open, then `ui-open-change {open: true}`. A cancelled request produces neither of the later two. |
| Readouts | The popup's `:popover-open` is the authority. Public projections are in section 7. No `open` property or attribute. |

No new event names are proposed: `ui-open-request` and `ui-open-change` already exist in `UI_EVENTS`.

## 4. Value channels

Open intent and actual visibility are separate channels (D-018). Nothing else in this family has a value channel: no form submission, no reset, no validity. The trigger is the host's element and the tooltip never submits anything.

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |
| Open intent | `open: boolean`, defined at first attachment. Fixed for the attachment. | `defaultOpen` (attribute `default-open`), applied once per attachment | `ui-open-request` (cancelable). Uncontrolled: not cancelling it lets the change go ahead. Controlled: the controller changes nothing and waits. | Controlled: the host assigns `.options` or calls `update()` with a changed `open`; the controller then shows or hides at once, without delay or grace. A changed `open` is the only acceptance; no timeout, and a host that does nothing leaves the tooltip as it is. | A new attachment (reconnect, structure change) re-applies `defaultOpen` and clears any pending request. | none |
| Actual visibility | not settable | The popup's `:popover-open`, sampled after every command and observed on `toggle` | none (observed, never requested) | `ui-open-change {open}` | cleared by destroy | none |
| Interaction intent (hover, focus, suppression) | none | private to the controller (the machines in section 6) | none | n/a | cleared by destroy and by reconnect | none |
| Disabled | `disabled` | `false` | none | n/a | n/a | none |
| Presence phase | derived by the popover | `idle` | none | derived from visibility and running animations | cleared on close or destroy | none |

Rules that make the two open channels coexist (shared rules 7 and 8; the popover contract rules, adapted):

1. **Intent is edge-triggered.** The controller compares each snapshot's `open` with the previous one. A changed value is a new intent. An unchanged value is not, so stale host intent never reopens a dismissed tooltip: if the popup is closed by Escape-then-acceptance, a script, an anchor loss or a yield while the host still says `true`, a later `update()` that still says `true` does nothing.
2. **Requests are sent only when the requested value differs from the intent**, and only after the interaction is final: a hover requests only when the delay has elapsed, not when the pointer arrives. A request whose value already equals the host's intent proceeds without asking, so a host that never updated its intent cannot make the tooltip unreachable.
3. **A request is single-shot.** At most one is pending (`request` counter in the machine context). An obsolete answer, such as a synchronous host update from inside the request callback, is recognised by that counter and ignored.
4. **Opening is controller-owned.** A script that calls `popup.showPopover()` directly is refused (the popover vetoes it, reason `native`); use `show()` or `open` (P-06). Closing by a script is observed, not vetoed.
5. **Disabled is a hard gate** on both channels (P-03).
6. Controlled tooltips take no part in warm-up (they neither yield nor warm): the host owns visibility, so another tooltip's interaction cannot close them behind the host's back.

## 5. DOM ownership and semantics

### 5.1 Ownership table

"Restore rule" is the shared conditional restore: on destroy the controller reinstates the original value only if the current value still equals its last write; a later host write is kept. `aria-describedby` is restored per token (section 5.7).

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Root (`ui-tooltip` or the attach root) | Content, `class`, `id`, the element's attributes (`disabled`, `default-open`, `delay`, `close-delay`, `trigger`, and the placement attributes) | `data-ui-root="tooltip"` (written after the popover's own write so every destroy order leaves it clean, as `select` does); `data-ui-state` (merged tokens, D-056: `open` from the composed popover, `disabled` from the tooltip); on the element only, `data-ui-ready` | none | Removed or restored on destroy |
| Trigger | Content, `type`, `id`, `class`, `tabindex`, labelling (`aria-label`, `aria-labelledby`), existing `aria-describedby` tokens, native `disabled` | one token in `aria-describedby` (the popup id). **Nothing else**: no `aria-expanded`, `aria-controls`, `aria-haspopup`, `popovertarget` or `disabled` (the composed popover runs with `triggerAttributes: false`) | focus, hover, activation, native `disabled` | Token-wise (5.7) |
| Popup | Content, `id`, `class`, labelling attributes, `hidden`/`inert`, pre-existing inline `style` | `role="tooltip"`; `popover="manual"` (written by the composed popover); `data-ui-placement`, `data-ui-transition`, `data-ui-trigger` (popover projections); an `id` only when absent; inline geometry (5.8) | actual visibility (`:popover-open`), top layer | Conditional restore. A generated `id` is removed only if unchanged. |
| Arrow | Content, `id`, `class` | `aria-hidden="true"`, `role="presentation"`, `data-ui-placement`, inline `position`, `top`, `right`, `bottom`, `left` (popover) | none | Conditional restore |
| Elements outside the root | Everything | Nothing. No `inert`, `aria-hidden`, scroll lock or document listener other than the visible-only Escape listener and the shared services' own. | n/a | n/a |

State roles and names. The popup has `role="tooltip"` and no focus: nothing inside is focusable, focus never moves into it, and the controller never calls `focus()` or `blur()`. The trigger's accessible name is the host's. The tooltip text is a description (`aria-describedby`), never a name: the controller writes no `aria-label` or `aria-labelledby` and never fills a nameless trigger (TOOLTIP-006). Essential instructions must not exist only in a tooltip; this is guidance for hosts, since the controller cannot detect it. Touch users have no hover and focus-by-tap does not qualify (B-03), so tooltip discovery is not available to them and nothing may depend on it.

### 5.2 Composition with the popover

`attachTooltip` composes `attachPopover` on the same root, as `select` and `menu` do. The order is fixed so every destroy order leaves the root clean:

1. Validate options (`TypeError`).
2. `lifetime(root, 'tooltip')`.
3. Discover parts with `part`/`optionalPart`; ensure the popup `id`; check the focusable-content rule. On failure destroy the lifetime and rethrow.
4. `attachPopover(root, popoverOptions())`. On failure destroy the lifetime and rethrow.
5. Write the tooltip's own attributes (`role`, the `aria-describedby` token) and `life.attr(root, 'data-ui-root', 'tooltip')` once more.
6. Create owners, register listeners, apply `defaultOpen`.

`popoverOptions()` is exactly:

| Popover option | Value | Why |
| --- | --- | --- |
| `triggerAction` | `'none'` | The tooltip is not a click popover: no `popovertarget`, no press toggle. Any focusable element can be the trigger. |
| `triggerAttributes` | `false` | A tooltip carries no `aria-expanded`, `aria-controls` or `aria-haspopup`; the trigger's `disabled` stays the host's (D-050). |
| `triggerType` | `'tooltip'` | `data-ui-trigger="tooltip"` on the popup. Needs C-03; until the orchestrator registers it the value is `'popover'` (fallback). |
| `nonModal` | `true` | Managed dismissal: native mode `manual`, no light dismiss, outside presses never dismiss, scroll closes. |
| `keyboardDismissDisabled` | `false` | Escape is handled by the tooltip's own visible-only listener, which runs first (5.6). |
| `closeOnFocusOut` | `false` | Focus never enters the popup. |
| `restoreFocus` | `false` | The tooltip never owns focus. With the default `true`, a hover-opened tooltip closed while focus was on the body would pull focus to the trigger (`restoreFocus()` treats a body-focused document as owned). |
| `initialFocus` | `'none'` | Nothing moves focus on open. |
| `placement`, `side`, `align`, `offset`, `crossOffset`, `containerPadding`, `shouldFlip`, `arrowBoundaryOffset`, `anchor` | the tooltip's own values | Positioning. `anchor` is the `anchor` option or the trigger. |
| `skipAnimation` | the current `instant` flag (6.1) | True for the one open or close that happens while the warm-up service is warm, or when a tooltip yields. The controller calls `popover.update()` immediately before the native command when the flag changes. |
| `onOpenRequest` | tooltip's translator | `scroll` becomes the machine event `SCROLL`; every other reason (`native`, `escape`, `outside-press`, `focus-out`) is cancelled by returning `false`. The popover never decides anything for a tooltip. |
| `onOpenChange` | forwards to the tooltip's `onOpenChange` | The coalesced actual-visibility notification. The tooltip machine does not use it as state; it uses its own `toggle` listener and the post-command sample. |
| `disabled`, `open`, `defaultOpen` | never passed | The tooltip owns them. The popover always runs uncontrolled and is driven only by `show()` and `hide()`. |

`popup.id`, `arrow` and the popover's `data-ui-state` token merging need no further wiring. The popover's `ANCHOR_LOST` (the trigger is disconnected, hidden or scrolled out of its clipping ancestors) closes the popup without a request; the tooltip observes it as an unrequested close (T row `open | OBSERVED closed`).

### 5.3 Pointer hover

Hover listeners: `pointerenter` and `pointerleave` (and `pointermove`, for the gate below) on the trigger; `pointerenter` and `pointerleave` on the popup. All are `pointer` events, so touch is identifiable by `pointerType`.

* **Qualifying pointer.** `pointerType` is `mouse` or `pen`. `touch` and an empty or unknown `pointerType` never qualify (TOOLTIP-003). The listener checks this and sends nothing for other pointers.
* **Trigger hover gate (source `getInteractionModality() === 'pointer'`).** When the document modality (`observeModality`) is not `keyboard`, a qualifying `pointerenter` is a hover at once. When it is `keyboard` (the last interaction was a key), the enter is held: the hover starts at the first `pointermove` from the same pointer, and not at all if none arrives before `pointerleave`. A real mouse movement dispatches `pointerenter` and then `pointermove` (U-1); an enter produced by the engine re-evaluating hover after layout does not (U-2). This is a local rule because `modality.ts` records `pointer` on `pointerdown`/`mousedown` only and decision MN-04 (record movement) was declined; the source's `useFocusVisible` also records movement. The gate is machine Q (6.2). P-07.
* **Popup hover** has no gate: a qualifying `pointerenter` on the popup is a `HOVER_ENTER` on `popup` (it keeps an open tooltip open and cancels a departure; it can never open a closed one).
* **Hover is one logical region**: trigger and popup. Moving from one to the other emits a leave and an enter; the machine records two flags and treats "either true" as hovering, so the departure grace bridges the gap (TOOLTIP-004).
* **`trigger: 'focus'`** ignores all hover, trigger and popup.
* **Pointer transit.** The departure grace (`closeDelay`) is the only transit mechanism. `hover.ts` (`towardsSubmenu`) tests a corridor towards a submenu on the `left` or `right` of a trigger and has no `top`/`bottom` form; tooltips sit mostly above or below, so it does not apply (P-12). A host that needs more time sets `closeDelay`.
* No effect on `:hover` styling: the browser's own `:hover` is untouched.

### 5.4 Focus

* **Qualifying focus.** A `focus` event on the trigger qualifies when the document modality is not `pointer` (source `isFocusVisible()`): after a key, or `virtual` (a script or assistive technology). A pointer press sets `pointer` before the browser focuses the element, so click-focus never opens a tooltip (B-03); a later Tab sets `keyboard`. `:focus-visible` is not used, because engines differ on when it matches a button.
* **Opens immediately** (no delay), including when warm.
* **`blur`** on the trigger ends focus. If the pointer is not hovering either region the tooltip closes at once (no grace); if it is, it stays (P-04, SD-03).
* A trigger already focused when the controller attaches is not sampled: the first qualifying event is the next focus. This avoids opening a tooltip with no event to attach it to, and follows `pointerenter` semantics for a resting pointer.
* The controller never moves focus: no `focus()`, `blur()` or `tabindex` write, in any state. TOOLTIP-007 asserts `document.activeElement` at every step.

### 5.5 Press

`pointerdown` (any pointer, any button) and `keydown` (any key except a handled Escape) on the trigger send `PRESS` when `shouldCloseOnPress` is true. This is the source behaviour, including its coarseness (a modifier key alone closes). A press cancels a pending open, or closes a visible tooltip at once, and suppresses it until the hover and focus that were active at that moment end (6.1, `suppressed`). `click` is not used.

### 5.6 Escape

Escape is owned only while the tooltip is visible. The controller keeps a child scope `escape` open from the observed open until the observed close, holding one `keydown` listener on the document in the **capture** phase. For `Escape` with `isComposing` false it calls `event.preventDefault()` and `event.stopPropagation()` and sends `ESCAPE`. Consequences:

* A parent modal dialog does not close: the dialog's Escape handler runs at the document in the bubble phase and honours `defaultPrevented` (modal contract 5.4), and `preventDefault()` also cancels the native `cancel` (measured elsewhere, fact 3). A nested `ui-popover` or menu popup is likewise left open; the tooltip is the innermost thing the user sees. A second Escape reaches the parent, because the tooltip is closed and the listener is gone.
* In `waiting` (nothing visible) Escape is not consumed: the listener does not exist, so the dialog closes normally. An IME composition Escape is never handled.
* The trigger's own `keydown` listener never sees a consumed Escape (propagation stopped at the document), so `PRESS` and `ESCAPE` cannot both fire.
* **Suppression** (6.1): Escape closes the tooltip and holds the initiators that were active (hover, focus, or both). Hover and focus that begin afterwards do not reopen it while a held initiator is still active; once every held initiator ends, the next interaction opens it normally. A new initiator (a different kind starting, or the same kind starting afresh) clears the suppression and is handled as a first interaction.
* Scroll in an ancestor scroll container of the trigger or the document, reported by the popover as a managed `scroll` request, is handled like Escape for suppression (6.1 row `open | SCROLL`).

### 5.7 The `aria-describedby` relationship

The controller owns exactly one token in the trigger's `aria-describedby`: the popup's `id`. It does not own the attribute.

* **Attach.** Tokens are `trigger.getAttribute('aria-describedby')` split on whitespace. If the id is absent it is appended and the controller records "contributed". If it is already present (React's `Tooltip` renders it) the value is left verbatim and the controller records "not contributed". The token is present while the tooltip is attached, open or not (SD-02): that is what lets assistive technology offer the description when the trigger receives focus.
* **Refresh and update.** Re-run the merge: a host that rewrote the attribute and dropped the token gets it back; a changed popup `id` replaces the previous id token; the host's other tokens, order and whitespace are preserved when nothing needs to change.
* **Destroy.** Remove the controller's token only if it contributed. If the attribute still equals the last value the controller wrote, restore the original attribute (absent means removed, an empty original is restored as empty). Otherwise remove just the token from the current value and keep everything the host added; remove the attribute only if no tokens remain and it was originally absent.
* The controller never writes `aria-labelledby`, `aria-label` or `aria-description`, on either element.

### 5.8 Functional geometry (style ownership)

The tooltip writes no style of its own. The composed popover writes, only while open, through `life.style`, with longhands, restored on close and on destroy only if still its own value:

| Selector (harness `styleOwnership`) | Properties | Writer |
| --- | --- | --- |
| `[data-ui-part="popup"]` | exactly `POSITION_STYLE_PROPERTIES` from `overlay.ts` (`position`, `top`, `right`, `bottom`, `left`, `margin-top`, `margin-right`, `margin-bottom`, `margin-left`, `max-width`, `max-height`, `overflow-x`, `overflow-y`, `position-area`) | the shared positioning service (K15), through the popover |
| `[data-ui-part="popup"]` | `--ui-trigger-width`, `--ui-trigger-anchor-point` | the popover on each placement |
| `[data-ui-part="arrow"]` | `position`, `top`, `right`, `bottom`, `left` | the popover on each placement |

There is no `html` row: the tooltip is non-modal, so nothing prevents scrolling. No colour, border, font, transform or transition is written.

### 5.9 Cleanup and restoration

| Event | Effect on owned writes |
| --- | --- |
| Close observed | Geometry restored (popover); `data-ui-state` loses `open`; the Escape scope and the visible-only listeners are released; the warm-up service is told `hidden`. |
| Disable | As close, plus the `disabled` token. |
| Destroy | Everything above, plus: popup closed silently; `role`, the `aria-describedby` token, a generated `id`, `data-ui-root`, `data-ui-state` restored or removed conditionally; both owners stopped; the popover handle destroyed; the modality and warm-up subscriptions released; any timer cancelled. A later host write to any of these is preserved. |

## 6. State machines

Two flat owners per attachment plus the element's own lifecycle machine that `UiElement` supplies (`detached`, `waiting`, `attaching`, `ready`, `failed`; not redefined here), and one small service machine proposed for the shared warm-up service (6.4). Owners send each other events through effects; none shares state.

| Owner | Purpose |
| --- | --- |
| **T** `interaction` | The single transition authority for the tooltip: hover and focus flags, delay and grace timers, open and close requests, the controlled-intent protocol, native observations, suppression, Escape ownership, warm-up membership. |
| **Q** `hover-gate` | Decides whether a trigger `pointerenter` is a qualifying hover (5.3) and reports `HOVER_ENTER`/`HOVER_LEAVE` for the trigger to T. |
| **W** `warmup` (service, C-01) | `cold`, `warm`, `cooling` for one document; yields other tooltips. |

The popover's own machines (visibility, presence) run inside the composed popover and are not restated; T observes them only through `toggle`, the post-command sample and the `onOpenRequest` translator.

### 6.1 Machine T: `interaction`

States: `closed`, `waiting` (hover delay pending), `opening` (open requested, awaiting acceptance or native show), `open` (observed visible), `leaving` (visible, departure grace pending), `closing` (close requested, awaiting acceptance or native hide), `suppressed` (closed; reopening forbidden until the held initiators end), `stopped` (after destroy).

Context:

| Field | Meaning |
| --- | --- |
| `options` | The accepted complete snapshot, resolved: `delay`, `closeDelay`, `trigger`, `shouldCloseOnPress`, `disabled`, `warmup`, `open`, plus the geometry values (which only feed `sync`). |
| `controlled`, `intent` | Fixed mode and the last accepted `open` (`undefined` uncontrolled; a controlled attachment starts at `false`, so an initial `open: true` is a change of intent). |
| `hoverTrigger`, `hoverPopup`, `focus` | The qualifying interactions currently active. Tracked in every state, including `closed` and while disabled. Hover flags are not set in `trigger: 'focus'` mode. |
| `held` | `{hover, focus}`: the initiators a suppression is waiting for. Empty outside `suppressed` and the `closing` that leads to it. |
| `epoch`, `generation` | `epoch` increments whenever a timer is armed or cancelled; `generation` identifies the attachment. A timer event carries both; a mismatch is `ignored(stale)`. |
| `request` | A counter incremented for every `request` effect; `COMMIT` and `REFUSED` carry it, and a mismatch is `ignored(obsolete)`. |
| `instant` | Whether the next native show or hide skips animation (warm hop or yield). |
| `cause` | The DOM event that began the current waiting or leaving phase (becomes the request's `originalEvent`). |
| `closeReason` | Why a hide is in flight (`leave`, `blur`, `press`, `escape`, `scroll`, `command`, `intent`, `disabled`, `yield`). Used only to choose the held set. |

Notation. `H` = `hoverTrigger || hoverPopup`; `F` = `focus`; `Q` = `H || F`. `ask(v, reason)`: in controlled mode, when `intent === v` the request is skipped and the commit effect (`nativeShow` or `nativeHide`) is produced directly; otherwise effect `request(v, reason)`. In uncontrolled mode `request` always runs first. Effect executors: `request` calls `onOpenRequest` and then sends `COMMIT` (uncontrolled, not cancelled), `REFUSED` (cancelled) or nothing (controlled, waiting for the host). `nativeShow` calls `popover.show()` and then samples visibility into `OBSERVED`; `nativeHide` likewise. `armOpen`/`armClose` start the single timer slot through the lifetime; `cancelTimer` clears it. `startEscape`/`stopEscape` own the capture listener. `engage`, `shown`, `hidden` are warm-up calls. `sync` pushes options to the popover, the warm-up membership and the `disabled` token. Every row also writes the flags it names; a row that only updates flags is `accepted` with no effects.

**Any state.**

| State | Event | Guard | Next | Context | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| any but `stopped` | `UPDATE` | options invalid | same | none | none | rejected (invalid option) |
| any but `stopped` | `UPDATE` | `(options.open !== undefined) !== controlled` | same | none | none | rejected (control mode cannot change) |
| any but `stopped` | `UPDATE` | valid | per the rows below | `options` replaced; controlled and `options.open !== intent` sets `intent` and also behaves as `INTENT` | `sync` | accepted |
| any but `stopped` | `DESTROY` | always | `stopped` | none | `cancelTimer`, `stopEscape`, popover destroyed (silent hide), `leave` warm-up (a visible member counts as `hidden` first), `release` (owners stopped, lifetime destroyed) | accepted |
| `stopped` | any | always | `stopped` | none | none | ignored (stopped); stale callbacks that still reach a stopped owner are counted and dropped by `send` |
| any | `OPEN_TIMER`, `CLOSE_TIMER` | `epoch` or `generation` differs | same | none | none | ignored (stale timer) |

**`UPDATE` effects by state** (applied together with the `UPDATE` row above).

| State | Change in the snapshot | Next | Effect | Disposition |
| --- | --- | --- | --- | --- |
| `waiting` | `disabled` becomes true, or `trigger` becomes `focus` | `closed` | `cancelTimer` | accepted |
| `opening` | `disabled` becomes true | `closed` | none (request withdrawn: `request` counter incremented) | accepted |
| `open`, `leaving` | `disabled` becomes true | `closing` (`closeReason: disabled`) | `cancelTimer`, `setInstant(false)`, `nativeHide` (no request) | accepted |
| `closing` | `disabled` becomes true | same | none | ignored (already closing) |
| `suppressed` | `disabled` becomes true | `closed` | `held` cleared | accepted |
| any | `warmup` or controlled-ness changes the membership | same | `sync` joins or leaves the service | accepted |
| `open`, `leaving` | geometry values changed | same | `sync` (popover `update`, which repositions) | accepted |
| `waiting`, `leaving` | `delay` or `closeDelay` changed | same | none (timers already armed keep their duration) | accepted |

**`closed`.**

| State | Event | Guard | Next | Context | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `closed` | `HOVER_ENTER` trigger | `trigger` is `focus` | `closed` | none | none | ignored (hover ignored in focus mode) |
| `closed` | `HOVER_ENTER` trigger | disabled | `closed` | `hoverTrigger = true` | none | accepted (flag only) |
| `closed` | `HOVER_ENTER` trigger | enabled, `warm` or `delay <= 0` | `opening` | `hoverTrigger = true`, `instant = warm`, `request++` | `engage`, `ask(true, 'hover')` | accepted |
| `closed` | `HOVER_ENTER` trigger | enabled, cold, `delay > 0` | `waiting` | `hoverTrigger = true`, `epoch++`, `cause = event` | `engage`, `armOpen(delay)` | accepted |
| `closed` | `HOVER_ENTER` popup | any | `closed` | `hoverPopup = true` | none | accepted (a hidden popup cannot be reached, so this is a race remnant) |
| `closed` | `HOVER_LEAVE` | any | `closed` | flag false | none | accepted |
| `closed` | `FOCUS_ENTER` | disabled | `closed` | `focus = true` | none | accepted |
| `closed` | `FOCUS_ENTER` | enabled | `opening` | `focus = true`, `instant = warm`, `request++` | `engage`, `ask(true, 'focus')` | accepted |
| `closed` | `FOCUS_LEAVE` | any | `closed` | `focus = false` | none | accepted |
| `closed` | `PRESS`, `ESCAPE`, `SCROLL` | any | `closed` | none | none | ignored (nothing to close; Escape is not consumed) |
| `closed` | `SHOW` | disabled | `closed` | none | none | rejected (disabled) |
| `closed` | `SHOW` | uncontrolled | `opening` | `instant = false` | `nativeShow` | accepted |
| `closed` | `SHOW` | controlled, `intent === true` | `opening` | `instant = false` | `nativeShow` | accepted |
| `closed` | `SHOW` | controlled, `intent !== true` | `closed` | `request++` | `request(true, 'command')` | accepted |
| `closed` | `HIDE` | any | `closed` | none | none | ignored (already closed) |
| `closed` | `INTENT(true)` | not disabled | `opening` | `instant = false` | `nativeShow` | accepted |
| `closed` | `INTENT(true)` | disabled | `closed` | none | none | ignored (disabled) |
| `closed` | `INTENT(false)`, `COMMIT`, `REFUSED`, `YIELD`, `CLOSE_TIMER`, `OPEN_TIMER` | any | `closed` | none | none | ignored |
| `closed` | `OBSERVED(open)` | observed visible (a race with a coalesced toggle) | `open` | none | `startEscape`, `shown` | accepted |
| `closed` | `OBSERVED(closed)` | any | `closed` | none | none | ignored (unchanged) |

**`waiting`.**

| State | Event | Guard | Next | Context | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `waiting` | `OPEN_TIMER` | current epoch and generation, `hoverTrigger`, enabled, `trigger` is `hover` | `opening` | `instant = false`, `request++` | `ask(true, 'hover', cause)` | accepted |
| `waiting` | `OPEN_TIMER` | current, but the guard above fails | `closed` | none | none | accepted (defensive; the leave would already have cancelled) |
| `waiting` | `HOVER_LEAVE` trigger | no `F` | `closed` | `hoverTrigger = false`, `epoch++` | `cancelTimer` | accepted |
| `waiting` | `HOVER_LEAVE` trigger | `F` | `waiting` | `hoverTrigger = false` | none | accepted (cannot occur: focus would have opened it) |
| `waiting` | `HOVER_ENTER`, `HOVER_LEAVE` popup | any | `waiting` | flag | none | accepted |
| `waiting` | `FOCUS_ENTER` | enabled | `opening` | `focus = true`, `instant = warm`, `epoch++`, `request++` | `cancelTimer`, `ask(true, 'focus')` | accepted |
| `waiting` | `PRESS` | `shouldCloseOnPress` | `suppressed` if held set not empty, else `closed` | `held = {hover: H, focus: F}`, `epoch++` | `cancelTimer` | accepted |
| `waiting` | `PRESS` | not `shouldCloseOnPress` | `waiting` | none | none | ignored |
| `waiting` | `ESCAPE`, `SCROLL`, `FOCUS_LEAVE` | any | `waiting` | `focus = false` for `FOCUS_LEAVE` | none | ignored (nothing visible; Escape not consumed) |
| `waiting` | `SHOW`, `INTENT(true)` | enabled | `opening` | `instant = false`, `epoch++` | `cancelTimer`, `nativeShow` (or `request` for a controlled `SHOW` with `intent !== true`, staying `waiting`) | accepted |
| `waiting` | `HIDE`, `INTENT(false)` | any | `closed` | `epoch++` | `cancelTimer` | accepted |
| `waiting` | `YIELD` | any | `closed` | `epoch++` | `cancelTimer` | accepted |

**`opening`.** Transient in uncontrolled mode (one drain); long-lived in controlled mode while the host decides.

| State | Event | Guard | Next | Context | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `opening` | `COMMIT(true)` | `request` matches | `opening` | none | `setInstant(instant)`, `nativeShow` | accepted |
| `opening` | `COMMIT`, `REFUSED` | `request` differs | same | none | none | ignored (obsolete answer) |
| `opening` | `REFUSED(true)` | `request` matches | `closed` | none | none | accepted (host cancelled: stays closed; flags kept, no retry until a new interaction) |
| `opening` | `INTENT(true)` | any | `opening` | none | `nativeShow` | accepted (host accepted) |
| `opening` | `INTENT(false)`, `HIDE`, `YIELD` | any | `closed` | `request++` | none | accepted |
| `opening` | `OBSERVED(open)` | any | `open` | none | `startEscape`, `shown` | accepted |
| `opening` | `OBSERVED(closed)` | any | `closed` | none | none | accepted (native show failed or was vetoed) |
| `opening` | `HOVER_LEAVE`, `FOCUS_LEAVE` | no `Q` remains | `closed` | flag false, `request++` | none | accepted (request withdrawn) |
| `opening` | `HOVER_LEAVE`, `FOCUS_LEAVE` | `Q` remains | `opening` | flag false | none | accepted |
| `opening` | `HOVER_ENTER`, `FOCUS_ENTER` | any | `opening` | flag true | none | accepted |
| `opening` | `PRESS` | `shouldCloseOnPress` | `suppressed` if held not empty, else `closed` | `held`, `request++` | none | accepted (withdrawn) |
| `opening` | `ESCAPE`, `SCROLL`, `SHOW`, `CLOSE_TIMER`, `OPEN_TIMER` | any | `opening` | none | none | ignored |

**`open`.**

| State | Event | Guard | Next | Context | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `open` | `HOVER_LEAVE` | `trigger` is `focus` | `open` | none | none | ignored |
| `open` | `HOVER_LEAVE` | no `Q` remains, `closeDelay > 0` | `leaving` | flag false, `epoch++`, `cause = event` | `armClose(closeDelay)` | accepted |
| `open` | `HOVER_LEAVE` | no `Q` remains, `closeDelay <= 0` | `closing` | flag false, `closeReason = leave`, `request++` | `ask(false, 'leave', event)` | accepted |
| `open` | `HOVER_LEAVE` | `Q` remains | `open` | flag false | none | accepted |
| `open` | `HOVER_ENTER`, `FOCUS_ENTER` | any | `open` | flag true | none | accepted |
| `open` | `FOCUS_LEAVE` | no `Q` remains | `closing` | `focus = false`, `closeReason = blur`, `request++` | `ask(false, 'blur', event)` | accepted (no grace) |
| `open` | `FOCUS_LEAVE` | `H` remains | `open` | `focus = false` | none | accepted |
| `open` | `PRESS` | `shouldCloseOnPress` | `closing` | `held = {hover: H, focus: F}`, `closeReason = press`, `request++` | `ask(false, 'press', event)` | accepted |
| `open` | `PRESS` | not `shouldCloseOnPress` | `open` | none | none | ignored |
| `open` | `ESCAPE` | always | `closing` | `held = {hover: H, focus: F}`, `closeReason = escape`, `request++` | `ask(false, 'escape', event)` | accepted |
| `open` | `SCROLL` | always | `closing` | `held`, `closeReason = scroll`, `request++` | `ask(false, 'scroll', event)` | accepted |
| `open` | `HIDE` | uncontrolled, or controlled with `intent === false` | `closing` | `closeReason = command` | `setInstant(false)`, `nativeHide` | accepted |
| `open` | `HIDE` | controlled, `intent !== false` | `open` | `request++` | `request(false, 'command')` | accepted |
| `open` | `INTENT(false)` | any | `closing` | `closeReason = intent` | `nativeHide` | accepted |
| `open` | `YIELD` | any | `closing` | `closeReason = yield`, `instant = true` | `setInstant(true)`, `nativeHide` | accepted (no request) |
| `open` | `OBSERVED(closed)` | unrequested (a script hid it, the anchor was lost) | `suppressed` if `Q` (as `held`), else `closed` | `held = {hover: H, focus: F}` | `stopEscape`, `hidden(closeDelay)` | accepted |
| `open` | `OBSERVED(open)`, `SHOW`, `INTENT(true)`, `CLOSE_TIMER`, `COMMIT`, `REFUSED` | any | `open` | none | none | ignored (unchanged or nothing pending) |

**`leaving`.**

| State | Event | Guard | Next | Context | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `leaving` | `CLOSE_TIMER` | current epoch and generation, no `Q` | `closing` | `closeReason = leave`, `request++` | `ask(false, 'leave', cause)` | accepted |
| `leaving` | `CLOSE_TIMER` | current, `Q` (defensive) | `open` | none | none | accepted |
| `leaving` | `HOVER_ENTER`, `FOCUS_ENTER` | any | `open` | flag true, `epoch++` | `cancelTimer` | accepted (re-entry; no notification of any kind) |
| `leaving` | `HOVER_LEAVE`, `FOCUS_LEAVE` | any | `leaving` | flag false | none | accepted |
| `leaving` | `PRESS`, `ESCAPE`, `SCROLL` | as in `open` | `closing` | as in `open`, `epoch++` | `cancelTimer`, `ask(false, reason, event)` | accepted (`PRESS` ignored when not `shouldCloseOnPress`) |
| `leaving` | `HIDE`, `INTENT(false)` | as in `open` | `closing` | `epoch++` | `cancelTimer`, `nativeHide` or `request` | accepted |
| `leaving` | `SHOW`, `INTENT(true)` | any | `open` | `epoch++` | `cancelTimer` | accepted |
| `leaving` | `YIELD` | any | `closing` | `closeReason = yield`, `instant = true`, `epoch++` | `cancelTimer`, `setInstant(true)`, `nativeHide` | accepted |
| `leaving` | `OBSERVED(closed)` | unrequested | `suppressed` if `Q`, else `closed` | `held`, `epoch++` | `cancelTimer`, `stopEscape`, `hidden(closeDelay)` | accepted |

**`closing`.** Transient in uncontrolled mode; long-lived in controlled mode while the host decides.

| State | Event | Guard | Next | Context | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `closing` | `COMMIT(false)` | `request` matches | `closing` | none | `nativeHide` | accepted |
| `closing` | `COMMIT`, `REFUSED` | `request` differs | same | none | none | ignored (obsolete) |
| `closing` | `REFUSED(false)` | `request` matches | `open` | `held` cleared | none | accepted (host kept it open; stays open until the next interaction) |
| `closing` | `INTENT(false)` | any | `closing` | none | `nativeHide` | accepted |
| `closing` | `INTENT(true)`, `SHOW` | a request is pending | `open` | `request++`, `held` cleared | none | accepted (close withdrawn) |
| `closing` | `HOVER_ENTER`, `FOCUS_ENTER` | a request is pending | `open` | flag true, `request++`, `held` cleared | none | accepted (re-entry withdraws a pending close) |
| `closing` | `HOVER_ENTER`, `FOCUS_ENTER` | no request pending (hide in flight) | `closing` | flag true | none | accepted |
| `closing` | `HOVER_LEAVE`, `FOCUS_LEAVE` | any | `closing` | flag false | none | accepted |
| `closing` | `PRESS`, `ESCAPE`, `SCROLL` | a request is pending | `closing` | `held` merged with current `H`, `F` | none | accepted (Escape is consumed by the listener; the machine keeps the stronger suppression) |
| `closing` | `OBSERVED(closed)` | any | `suppressed` if `held` not empty, else `closed` | `held` kept or cleared | `stopEscape`, `hidden(closeDelay)` | accepted |
| `closing` | `OBSERVED(open)` | any | `open` | `held` cleared | none | accepted (the hide did not happen) |
| `closing` | `YIELD`, `HIDE`, `CLOSE_TIMER`, `OPEN_TIMER` | any | `closing` | none | none | ignored |

**`suppressed`.**

| State | Event | Guard | Next | Context | Effect and cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| `suppressed` | `HOVER_LEAVE` trigger or popup | `H` ends | `suppressed` or `closed` | `hover` flag false; `held.hover = false`; `closed` when `held` is empty | none | accepted |
| `suppressed` | `FOCUS_LEAVE` | always | `suppressed` or `closed` | `focus = false`; `held.focus = false`; `closed` when `held` is empty | none | accepted |
| `suppressed` | `HOVER_ENTER` trigger | enabled, `hover` mode (a new initiator) | `waiting` or `opening` | `held` cleared, as `closed | HOVER_ENTER trigger` | `engage`, `armOpen` or `ask` | accepted |
| `suppressed` | `FOCUS_ENTER` | enabled (a new initiator) | `opening` | `held` cleared, as `closed | FOCUS_ENTER` | `engage`, `ask(true, 'focus')` | accepted |
| `suppressed` | `HOVER_ENTER` popup | any | `suppressed` | flag | none | accepted |
| `suppressed` | `SHOW`, `INTENT(true)` | enabled | `opening` | `held` cleared | `nativeShow` (or `request` for a controlled `SHOW`) | accepted (an explicit command overrides suppression) |
| `suppressed` | `PRESS`, `ESCAPE`, `SCROLL`, `HIDE`, `INTENT(false)`, `YIELD`, `COMMIT`, `REFUSED`, `OBSERVED` | any | `suppressed` | none | none | ignored |

Invariants. At most one timer is armed (`waiting` or `leaving`); `stopEscape` has run in `closed`, `waiting`, `opening` (before the observed open) and `suppressed`; the Escape listener exists exactly while the observed state is open, leaving or closing; `held` is non-empty only in `closing` and `suppressed`; `open` is the only state whose popup is natively visible besides `leaving` and `closing`; a `request` effect is emitted at most once per interaction decision; and `ui-open-change` is never produced by this machine (the popover's `toggle` notification is the only source).

Event provenance (so the executor and the cases agree). `HOVER_ENTER` and `FOCUS_ENTER` carry `warm` (the warm-up service's `warm` read by the listener at the moment of the event, so the transition stays pure) and the DOM event. `HOVER_LEAVE` carries its event. `SCROLL` arrives only from the popover's `onOpenRequest` translator. `OBSERVED` arrives from the post-command sample (`source: 'sample'`) and from the tooltip's own `toggle` listener on the popup (`source: 'toggle'`); the later `toggle` after a sample is `ignored (unchanged)`. `YIELD` arrives from the warm-up service. `INTENT` is produced by `UPDATE` in controlled mode.

### 6.2 Machine Q: `hover-gate`

States `idle`, `pending`, `hovering`, `stopped`. Q holds one context field, nothing else; it exists because the gate is an independent decision about pointer input and must not live in T.

| State | Event | Guard | Next | Effect | Disposition |
| --- | --- | --- | --- | --- | --- |
| `idle` | `ENTER` | `pointerType` is `mouse` or `pen`, modality is not `keyboard` | `hovering` | send `HOVER_ENTER(trigger)` to T | accepted |
| `idle` | `ENTER` | `mouse` or `pen`, modality is `keyboard` | `pending` | none | accepted (held until real movement, U-1) |
| `idle` | `ENTER` | any other pointer (`touch`, unknown) | `idle` | none | ignored (not a hover) |
| `pending` | `MOVE` | `pointerType` is `mouse` or `pen` | `hovering` | send `HOVER_ENTER(trigger)` | accepted |
| `pending` | `MOVE` | other pointer | `pending` | none | ignored |
| `pending` | `LEAVE` | always | `idle` | none | accepted (the hover never qualified; U-2) |
| `hovering` | `LEAVE` | always | `idle` | send `HOVER_LEAVE(trigger)` | accepted |
| `hovering` | `ENTER`, `MOVE` | always | `hovering` | none | ignored |
| `idle` | `LEAVE`, `MOVE` | always | `idle` | none | ignored |
| any | `DESTROY` | always | `stopped` | none | accepted; stopped owner drops late events |

`pointerType` and the document modality are read by the listener and carried on the event. The popup is not gated and has no machine: its listeners send `HOVER_ENTER`/`HOVER_LEAVE` for `popup` directly for `mouse` and `pen`.

### 6.3 Initialisation, option changes, refresh, disconnect and destroy

| Situation | Behaviour |
| --- | --- |
| **Initial attach** (`attachTooltip` or the element's `attachController`) | (1) validate options (`TypeError`); (2) `lifetime(root, 'tooltip')`; (3) discover parts, ensure the popup id, check the focusable-content rule; (4) `attachPopover(root, popoverOptions())`; (5) write `role`, the `aria-describedby` token and `data-ui-root`; (6) create T and Q and the modality subscription; join the warm-up service when uncontrolled and `warmup !== false`; register listeners (trigger: `pointerenter`, `pointerleave`, `pointermove`, `focus`, `blur`, `pointerdown`, `keydown`; popup: `pointerenter`, `pointerleave`, `toggle`); (7) send T `UPDATE` with the initial options (starts a controlled host's intent at `false`); (8) apply `defaultOpen` (uncontrolled, enabled): `SHOW` with no request. No request and no `ui-open-request` is emitted for the initial state. |
| **`update(options)`** | One `UPDATE`; complete snapshot; rejected snapshots change nothing. |
| **`refresh()`** | Re-merges the `aria-describedby` token, picks up an `id` change, re-checks content, calls `popover.refresh()` (resample and reposition). |
| **Element: parts replaced** | `structure()` changes: destroy, then attach (new owners; `defaultOpen` reapplied; nothing preserved). |
| **Element: disconnect** | `DESTROY` through the base's release. The popup closes silently. Nothing is preserved (there is no uncontrolled value). Reconnect attaches afresh with no timers, no flags, a closed popup, and the generation advanced. |
| **Element: adoption into another document** | Disconnect releases the old document's warm-up membership and modality subscription before connect acquires the new document's. |
| **Stale callbacks** | Every timer, listener, subscription and native callback belongs to the attachment's lifetime or a child scope, and every deferred event carries `epoch` and `generation`. A destroyed owner counts and drops late events (`send` on a stopped owner). A replacement attachment on the same root gets new owners and a new generation, so nothing from the removed instance can reach it. |

### 6.4 Shared warm-up service (proposed, C-01)

The brief asks for explicit coordination without an implicit global singleton; the orchestrator's family note asks for a per-document service. This contract specifies a per-`Document` service in `src/internal/warmup.ts` with explicit acquisition and release, like `modality.ts`. Interface:

```ts
/** After the last tooltip hides, how long the document stays warm at least (source TOOLTIP_COOLDOWN). */
export const WARMUP_COOLDOWN_MS = 500;

export interface WarmupMember {
  /** Another member engaged. Close at once, with no grace and no exit animation. Called synchronously from `engage()`, never for the engaging member. A member with nothing visible or pending ignores it. */
  readonly yield: () => void;
}

export interface WarmupHandle {
  /** True from the first `shown()` until the cool-down after the last `hidden()` elapses. Read-only; safe to read in an event listener. */
  readonly warm: boolean;
  /** This member begins a qualifying interaction: every other member's `yield` runs. Does not change `warm`. */
  engage(): void;
  /** This member is now visible: `warm` becomes true and any cool-down is cancelled. */
  shown(): void;
  /** This member is no longer visible: start (or restart) the cool-down of max(WARMUP_COOLDOWN_MS, closeDelayMs). When it elapses `warm` becomes false. A no-op while cold. */
  hidden(closeDelayMs: number): void;
  /** Leave the service. Idempotent; also runs when `scope` ends. A member that is still visible counts as hidden first. When the last member leaves the per-document service and its timer are released. */
  leave(): void;
}

/** Join the document's service, creating it for the first member. The membership is owned by `scope`. */
export function joinWarmup(scope: Scope, doc: Document, member: WarmupMember): WarmupHandle;
```

The service is a flat machine of its own (one per document, counted as one `services` entry; each membership is one `subscriptions` entry; the cool-down is one `timers` entry on the service's scope):

| State | Event | Guard | Next | Effect | Disposition |
| --- | --- | --- | --- | --- | --- |
| `cold` | `SHOWN` | always | `warm` | none | accepted |
| `cold` | `HIDDEN` | always | `cold` | none | ignored (nothing to cool down) |
| `cold`, `warm`, `cooling` | `ENGAGE(member)` | always | same | call `yield` on every other member | accepted |
| `warm`, `cooling` | `SHOWN` | always | `warm` | cancel the cool-down timer | accepted |
| `warm` | `HIDDEN(ms)` | always | `cooling` | arm the cool-down for `max(500, ms)` | accepted |
| `cooling` | `HIDDEN(ms)` | always | `cooling` | rearm | accepted |
| `cooling` | `COOLDOWN_END(epoch)` | current epoch | `cold` | none | accepted |
| `cooling` | `COOLDOWN_END(epoch)` | stale epoch | `cooling` | none | ignored |
| any | `LEAVE(member)` | members remain | same | a visible leaver counts as `HIDDEN` | accepted |
| any | `LEAVE(member)` | last member | `destroyed` | cancel timer, release the service | accepted |

`warm` is `state !== 'cold'`. A tooltip that is `cooling` and `warm` opens a new hover at once (`instant`); the source's `closeTimeout` condition (a pending grace of the same tooltip shows it again) is the `leaving` re-entry row, not a service concern. Fallback if C-01 is declined: a private module `behaviours/tooltip/warmup.ts` with the same interface and the same machine, which is per document but cannot be consumed by `preview-trigger` (which the orchestrator said would share it).

## 7. Public projections

| Subject | Projection | Meaning | Source of truth | Semantic or native counterpart |
| --- | --- | --- | --- | --- |
| `ui-tooltip` | `data-ui-ready` `"true"` or `"false"` | Attached and reconciled, or waiting or invalid | `UiElement` lifecycle machine | none |
| Root | `data-ui-state` token `open` | The popup is actually open | `isOpen(popup)` observed through the composed popover (its token contribution) | `:popover-open` on the popup |
| Root | `data-ui-state` token `disabled` | The `disabled` option | the tooltip's context (its token contribution) | none (the trigger's own `disabled` is untouched) |
| Root | canonical order `disabled open` | `disabled` and `open` are never both present after a step settles (disabling closes) | merge (D-056) | |
| Popup | `role="tooltip"` | The element is a tooltip | controller | the semantic attribute |
| Popup | `popover="manual"` | Native mode | the composed popover | native |
| Popup | `data-ui-placement` `top`, `bottom`, `left`, `right` | Resolved side after flipping, present only while open | the positioning service through the popover | RAC `data-placement` (SD-16) |
| Popup | `data-ui-transition` `entering`, `exiting` | Presence phase; absent when the open or close is a warm hop or a yield (`skipAnimation`) | the popover's presence owner | RAC `data-entering`, `data-exiting`. Not a state token. |
| Popup | `data-ui-trigger="tooltip"` | The component that opened the popup | options, through the popover (C-03) | RAC `data-trigger` has no tooltip form |
| Arrow | `data-ui-placement`, `aria-hidden="true"`, `role="presentation"` | Mirrors the popup's resolved side; presentation only | the popover | RAC `data-placement` on `OverlayArrow` |
| Trigger | `aria-describedby` token = popup id | The relationship, present for the whole attachment | the controller (5.7) | the semantic attribute is the counterpart |
| Trigger | **no** `aria-expanded`, `aria-controls`, `aria-haspopup`, `popovertarget` | A tooltip is descriptive, not a disclosure | n/a | n/a |
| Root | `data-ui-activity`, `data-ui-result` | **Not applicable.** No asynchronous operation belongs to this family. Never written. | n/a | n/a |
| Root | hover and focus | Not projected. The browser's `:hover` and `:focus-visible` remain the styling hooks. Suppression, waiting and leaving are private interaction phases and are not projected. | n/a | n/a |

The CSS-facing aliases that already existed (`.ui-tooltip`, `role="tooltip"`, `popover="manual"`, `:popover-open`, `aria-describedby`) are unchanged. No compatibility alias is created for RAC's `data-placement`, `data-entering`, `data-exiting`: Keel's attribute names are the `data-ui-*` forms above.

## 8. Acceptance matrix

One spec file, `tests/browser/tooltip.spec.js`, plain JavaScript, using `componentFile` and `expectReleased` as `verifyReleased`. Entry `/build/elements/tooltip.js`, tags `['ui-tooltip']`, `controlledClock: true` (delays, grace, cool-down and placement frames are all clock-driven; `suite.advance(n)` runs them). `styleOwnership` is exactly the table in 5.8. Direct-attachment cases import `/build/behaviours/tooltip.js` and may call `destroy()`; they are kept apart from the element cases that rely on disconnection. Cases that need a dialog, a popover or a menu import `/build/elements/dialog.js` or `/build/elements/popover.js` inside the case. Pointer input is real `page.mouse` movement for hover (a hover is a movement) and `pointerPress` for presses (D-047); there is no `force: true`.

Totals: **140 matrix rows, 139 browser rows producing 178 named browser cases** once the generated rows are expanded (the `Cases` column is the number generated by a row). 1 row is non-browser evidence (TOOLTIP-113). Every title begins with its requirement ID. Per requirement:

| Requirement | Rows | Cases |
| --- | --- | --- |
| TOOLTIP-001 | 9 | 14 |
| TOOLTIP-002 | 9 | 13 |
| TOOLTIP-003 | 4 | 4 |
| TOOLTIP-004 | 7 | 7 |
| TOOLTIP-005 | 9 | 9 |
| TOOLTIP-006 | 8 | 8 |
| TOOLTIP-007 | 5 | 10 |
| TOOLTIP-008 | 6 | 8 |
| TOOLTIP-009 | 9 | 10 |
| TOOLTIP-010 | 8 | 14 |
| TOOLTIP-011 | 8 | 8 |
| TOOLTIP-012 | 6 | 6 |
| TOOLTIP-013 | 4 | 6 |
| TOOLTIP-014 | 2 | 3 |
| TOOLTIP-101 | 3 | 5 |
| TOOLTIP-102 | 11 | 14 |
| TOOLTIP-103 | 5 | 7 |
| TOOLTIP-104 | 4 | 9 |
| TOOLTIP-105 | 2 | 3 |
| TOOLTIP-106 | 4 | 4 |
| TOOLTIP-107 | 5 | 5 |
| TOOLTIP-108 | 5 | 5 |
| TOOLTIP-109 | 6 | 6 |
| TOOLTIP-113 | 1 | 0 |

Brief requirements TOOLTIP-001 to TOOLTIP-014 are each expanded into independently observable cases. New requirements resolved by this contract: **TOOLTIP-101** legacy migration and compatibility, **102** controlled open intent and request protocol, **103** commands and `defaultOpen`, **104** option validation and attributes, **105** presence and warm-up animation skipping, **106** scroll and anchor loss, **107** native visibility authority, **108** public projections and ownership, **109** hover and focus qualification, **113** React adapter compatibility (non-browser).

Fixture rules (no authored CSS): the default fixture is `<input id="before"><ui-tooltip><button type="button" data-ui-part="trigger" tabindex="0">Copy</button><div id="tip" data-ui-part="popup">Copy the reference</div></ui-tooltip>`. The `tabindex="0"` makes pointer focus and Tab behave alike in WebKit (D-017, D-043); keyboard focus is reached with `Tab` from `#before`. A log helper records `ui-open-request` (detail, `defaultPrevented`) and `ui-open-change` on the element before connection (installed from the `suite.mount` initialiser). Placement uses native spacers (`<canvas width height>`), `dir`, and text; scrolling uses a parent with `overflow` set through a native attribute-free container (a nested `ui-popover` popup, as the popover suite does) or the document. Defaults under test: `delay` 500, `closeDelay` 100, cool-down 500. "Open" means the popup is `:popover-open` and visible. "Hover" is `page.mouse.move` onto the trigger centre; "leave" moves to a point away from every fixture element. Exit animations use real Web Animations started from a `beforetoggle` handler and finished explicitly. Engine differences get a comment and still assert something in every engine.

Known evidence gaps (recorded, not hidden, not counted as passing): **G-01** trusted pen input cannot be generated; pen hover is a labelled simulation. **G-02** trusted touch needs `contextOptions: { hasTouch: true }`; Chromium and WebKit run the real tap, Firefox runs the simulation only (U-5). **G-03** the engine re-evaluating hover after layout (U-2) cannot be generated as trusted input; simulated and labelled. **G-04** screen-reader behaviour of the always-present `aria-describedby` and of `role="tooltip"` is manual evidence only; role and accessible description are asserted through Playwright locators, which is not a screen-reader test. **G-05** pinch zoom and virtual-keyboard viewport changes. **G-06** exit animation driven by authored CSS (`allow-discrete`) is represented by Web Animations.

### Matrix

| Requirement ID | Source or rationale | Setup and input | Observable result | Browser projects | Case title | Cases |
| --- | --- | --- | --- | --- | --- | --- |
| TOOLTIP-001 | Brief 001; source focus opens immediately | Default fixture. `Tab` from `#before` to the trigger. | Open at once with no clock advance; one request `{true, 'focus'}`, one change `{open: true}`; `document.activeElement` is still the trigger. | chromium, firefox, webkit | TOOLTIP-001 keyboard focus opens at once | 1 |
| TOOLTIP-001 | Brief 001; legacy 500 | Hover the trigger. `advance(499)`, then `advance(1)`. | Closed and no request at 499; open at 500 with one request `{true, 'hover'}` carrying the `pointerenter` as `originalEvent`; one change. | chromium, firefox, webkit | TOOLTIP-001 hover opens after the default delay | 1 |
| TOOLTIP-001 | Brief 001 (pen); G-01 | Simulation: a synthetic `pointerenter` with `pointerType: 'pen'` after a mouse-free page state. `advance(500)`. | Opens at 500. Labelled simulation. | chromium, firefox, webkit | TOOLTIP-001 pen hover opens after the delay (simulation) | 1 |
| TOOLTIP-001 | Brief 001; boundaries | `delay` 0, 120, 1500 (generated). Hover, advance to one less than the delay, then one more. | 0: open on the hover with no advance. 120 and 1500: closed one before, open at the delay. | chromium, firefox, webkit | TOOLTIP-001 explicit delay of {0, 120, 1500} | 3 |
| TOOLTIP-001 | Legacy alias | `hoverDelay: 250`; then `hoverDelay: 250` with `delay: 100`. | Opens at 250; with both, `delay` wins (100). | chromium, firefox, webkit | TOOLTIP-001 hoverDelay is an alias that delay overrides | 2 |
| TOOLTIP-001 | Brief 001; legacy 100 | Open by hover, move away. `advance(99)`, then `advance(1)`. | Open at 99; closed at 100; one request `{false, 'leave'}`, one change `{open: false}`. | chromium, firefox, webkit | TOOLTIP-001 pointer departure closes after the default grace | 1 |
| TOOLTIP-001 | Brief 001; boundaries | `closeDelay` 0 and 400, and legacy `leaveDelay: 400` (generated). | 0: closed on the leave with no advance. 400 (either name): open at 399, closed at 400. | chromium, firefox, webkit | TOOLTIP-001 explicit closeDelay of {0, 400} and leaveDelay | 3 |
| TOOLTIP-001 | Source blur closes at once | Open by focus. `Tab` away. | Closed at once with no advance; one request `{false, 'blur'}`. | chromium, firefox, webkit | TOOLTIP-001 blur closes without grace | 1 |
| TOOLTIP-001 | Shared rules 6 (attributes) | Element with `delay="300" close-delay="50"`; then set `delay` to 800 by attribute. | 300/50 applied; the later attribute applies to the next interaction. | chromium, firefox, webkit | TOOLTIP-001 delay and close-delay attributes | 1 |
| TOOLTIP-002 | Brief 002; source `trigger` | `trigger: 'focus'`. Hover, `advance(5000)`; then focus by Tab. | Hover never opens; Tab opens at once. | chromium, firefox, webkit | TOOLTIP-002 focus-only mode ignores hover and opens on focus | 2 |
| TOOLTIP-002 | Brief 002; source press | Open by hover; `pointerPress` on the trigger. `advance(5000)` with the pointer still over it. | Closed at once, one request `{false, 'press'}`; no reopen while the pointer stays. | chromium, firefox, webkit | TOOLTIP-002 pointer press closes and suppresses | 1 |
| TOOLTIP-002 | Brief 002 | As above, then leave, re-enter, `advance(500)`. | Opens again after the full delay. | chromium, firefox, webkit | TOOLTIP-002 suppression ends when the hover ends | 1 |
| TOOLTIP-002 | Brief 002 | Open by focus; press `Enter`, then separately `a`. | Each closes at once with reason `press`. | chromium, firefox, webkit | TOOLTIP-002 any key on the trigger closes (Enter, a) | 2 |
| TOOLTIP-002 | Brief 002; `shouldCloseOnPress: false` | Open by hover; press the pointer; then focus-open and press `Enter`. | Stays open in both; no request. | chromium, firefox, webkit | TOOLTIP-002 shouldCloseOnPress false keeps it open (pointer, key) | 2 |
| TOOLTIP-002 | Source: press cancels pending open | Hover, `advance(300)`, press, `advance(5000)`. | Never opens; one `press` cancel leaves no request. | chromium, firefox, webkit | TOOLTIP-002 press while waiting cancels the pending open | 1 |
| TOOLTIP-002 | Brief 002 disabled | `disabled`: hover `advance(5000)`; separately Tab focus. | No request, no change, in both. | chromium, firefox, webkit | TOOLTIP-002 disabled ignores hover and focus | 2 |
| TOOLTIP-002 | Brief 002 disabled | Hover (waiting), then `update({disabled: true})`, `advance(5000)`. | Never opens. | chromium, firefox, webkit | TOOLTIP-002 disabling while waiting cancels the intent | 1 |
| TOOLTIP-002 | Brief 002; P-03 | Open by hover, then `update({disabled: true})`; then `update({})` while still hovering. | Closes at once with no request; one change; `data-ui-state` has `disabled`. Re-enabling does not reopen; leave and re-enter then opens after the delay. | chromium, firefox, webkit | TOOLTIP-002 disabling an open tooltip closes it and re-enabling does not reopen | 1 |
| TOOLTIP-003 | Brief 003; U-5 | Trusted tap on the trigger (`hasTouch`), `advance(5000)`. | No request, no change; no tooltip. | chromium, webkit | TOOLTIP-003 a real tap does not open a tooltip | 1 |
| TOOLTIP-003 | Brief 003; G-02 | Simulation (all engines): synthetic `pointerenter` and `pointermove` with `pointerType: 'touch'`; `advance(5000)`. | No open, no request. Labelled simulation. | chromium, firefox, webkit | TOOLTIP-003 a touch hover event is ignored (simulation) | 1 |
| TOOLTIP-003 | Brief 003 scrolling | Simulation: touch `pointerenter`, then `pointercancel` and `pointerleave`, as a scroll gesture would; `advance(5000)`. | No open; no flag stuck: a later real hover opens normally after the delay. | chromium, firefox, webkit | TOOLTIP-003 a touch scroll gesture leaves no state behind (simulation) | 1 |
| TOOLTIP-003 | Source press | Open by Tab focus, then a touch `pointerdown` on the trigger (simulation). | Closes with reason `press`. | chromium, firefox, webkit | TOOLTIP-003 a touch press closes an open tooltip (simulation) | 1 |
| TOOLTIP-004 | Brief 004 | Open by hover; move the pointer across the gap onto the popup within the grace. | Stays open; across the whole sequence exactly one request (`true`) and one change (`true`); no close request. | chromium, firefox, webkit | TOOLTIP-004 transit to the tooltip keeps it open without repeated notifications | 1 |
| TOOLTIP-004 | Brief 004 | Open; pointer on the popup; `advance(5000)`. | Still open. Then leave the popup: closed after `closeDelay`, one close request, one change. | chromium, firefox, webkit | TOOLTIP-004 resting on the tooltip holds it open and leaving closes it once | 1 |
| TOOLTIP-004 | Brief 004 | Open; leave the trigger, `advance(60)`, re-enter. | Stays open at `advance(5000)`; counts unchanged. | chromium, firefox, webkit | TOOLTIP-004 re-entry cancels the departure timer | 1 |
| TOOLTIP-004 | Source: hover end does not close focused trigger (SD-03) | Open by Tab focus, hover and leave the trigger, `advance(5000)`; then Tab away. | Open after the pointer leaves; closed at the blur. | chromium, firefox, webkit | TOOLTIP-004 pointer departure does not close while keyboard focus remains | 1 |
| TOOLTIP-004 | Source `trigger: focus` | `trigger: 'focus'`, open by Tab; hover the popup then Tab away. | Closes at the blur at once: popup hover is ignored in focus mode. | chromium, firefox, webkit | TOOLTIP-004 focus-only mode ignores popup hover | 1 |
| TOOLTIP-004 | Brief 004 races | Three enter-leave-enter cycles on the trigger within the delay, then rest. | Opens once, at the delay after the last enter; one request. | chromium, firefox, webkit | TOOLTIP-004 repeated enter and leave opens once | 1 |
| TOOLTIP-004 | U-4 | Open by hover on the popup, then hide it with `hide()` while the pointer is on it. | One change; no stuck hover flag: the next hover opens after the delay. | chromium, firefox, webkit | TOOLTIP-004 a hovered popup that hides leaves no hover state | 1 |
| TOOLTIP-005 | Brief 005 | Open by hover; press `Escape` with focus on the trigger. | Closed; request `{false, 'escape'}`; the `keydown` is `defaultPrevented`. | chromium, firefox, webkit | TOOLTIP-005 Escape closes the tooltip | 1 |
| TOOLTIP-005 | Brief 005 | After Escape keep the pointer over the trigger and move within it; `advance(5000)`. | No reopen. | chromium, firefox, webkit | TOOLTIP-005 hover does not reopen after Escape | 1 |
| TOOLTIP-005 | Brief 005 | Leave, re-enter, `advance(500)`. | Opens normally. | chromium, firefox, webkit | TOOLTIP-005 suppression ends with the initiating hover | 1 |
| TOOLTIP-005 | Brief 005 | Open by Tab focus; Escape; `advance(5000)`; blur; Tab again. | Stays closed while focused; opens at once at the new focus. | chromium, firefox, webkit | TOOLTIP-005 suppression ends with the initiating focus | 1 |
| TOOLTIP-005 | Brief 005; new initiator | Open by hover; Escape; then Tab to the trigger. | Opens at once (a new initiator clears suppression). | chromium, firefox, webkit | TOOLTIP-005 a new initiator clears suppression | 1 |
| TOOLTIP-005 | Brief 005; U-3 | Trigger inside a native modal `<dialog>`. Hover to open; Escape; then Escape again. | First Escape closes the tooltip only (dialog still `open`, no `cancel`); the second closes the dialog. | chromium, firefox, webkit | TOOLTIP-005 Escape leaves a native modal dialog open | 1 |
| TOOLTIP-005 | Brief 005 | The same inside a `ui-dialog`. | Same: the dialog's `ui-open-change` does not fire on the first Escape. | chromium, firefox, webkit | TOOLTIP-005 Escape leaves a ui-dialog open | 1 |
| TOOLTIP-005 | Brief 005: only while visible | In the dialog, hover and `advance(100)` (still waiting), press Escape. | The dialog closes; the keydown was not `defaultPrevented`. | chromium, firefox, webkit | TOOLTIP-005 Escape is not consumed while nothing is visible | 1 |
| TOOLTIP-005 | Shared rules 8 (IME) | Simulation: an Escape `keydown` with `isComposing: true` while open. | Ignored; the tooltip stays open. Labelled simulation. | chromium, firefox, webkit | TOOLTIP-005 composing Escape is ignored (simulation) | 1 |
| TOOLTIP-006 | Brief 006; K12 | Trigger `aria-describedby="hint help"`; attach. | Tokens `hint help tip` (order kept, one `tip`); `update()` and `refresh()` add no duplicate. | chromium, firefox, webkit | TOOLTIP-006 existing tokens are kept and the id added once | 1 |
| TOOLTIP-006 | Brief 006 | No attribute; attach; disconnect. | Attribute is `tip` while attached and absent after. | chromium, firefox, webkit | TOOLTIP-006 an absent attribute is removed on destroy | 1 |
| TOOLTIP-006 | React-authored token | Attribute already `tip`; attach; destroy. | Unchanged verbatim at both points (no contribution). | chromium, firefox, webkit | TOOLTIP-006 a pre-existing tooltip token is not removed | 1 |
| TOOLTIP-006 | Brief 006; shared rules 5 | After attach the host appends `extra`; destroy. | `extra` survives, `tip` is removed. | chromium, firefox, webkit | TOOLTIP-006 destroy removes only its own token | 1 |
| TOOLTIP-006 | Brief 006 | Host rewrites the attribute to `other`; element mutation (or `refresh()` for a direct handle). | `other tip`. | chromium, firefox, webkit | TOOLTIP-006 a host rewrite that drops the token is repaired | 1 |
| TOOLTIP-006 | Dynamic id | Change the popup `id` while attached; reconcile. | The old token is replaced by the new id; host tokens kept. | chromium, firefox, webkit | TOOLTIP-006 a changed popup id replaces its token | 1 |
| TOOLTIP-006 | Brief 006 (name) | `getByRole('button', {name: 'Copy'})` before attach, after attach and while open; `toHaveAccessibleDescription('Copy the reference')`. An icon-only trigger with `aria-label`. | Name unchanged; description exposed; no `aria-label`, `aria-labelledby` or `aria-description` added to the trigger. | chromium, firefox, webkit | TOOLTIP-006 the tooltip describes and never names the trigger | 1 |
| TOOLTIP-006 | Brief 006 | A trigger with no text and no label. | Its accessible name is still empty: the tooltip text does not become the name. | chromium, firefox, webkit | TOOLTIP-006 a nameless trigger stays nameless | 1 |
| TOOLTIP-007 | Brief 007 | Direct `attachTooltip` with a popup containing, in turn, `<button>`, `<a href>`, `<input>`, `<textarea>`, `tabindex="-1"`, `contenteditable`. | Throws `Tooltip content must be non-interactive text`; nothing is written (no role, no token, no `data-ui-root`). | chromium, firefox, webkit | TOOLTIP-007 interactive popup content is rejected ({button, link, input, textarea, tabindex, contenteditable}) | 6 |
| TOOLTIP-007 | Brief 007 | `ui-tooltip` with a focusable popup. | The error is reported (`consumeBrowserErrors`), `data-ui-ready="false"`, trigger has no `aria-describedby`. | chromium, firefox, webkit | TOOLTIP-007 the element reports focusable content and stays unready | 1 |
| TOOLTIP-007 | Brief 007; 2.1 structure | A ready element; add a `<button>` to the popup; then remove it. | Reattachment fails and is reported (unready); removing it recovers (`data-ui-ready="true"`). | chromium, firefox, webkit | TOOLTIP-007 content gained after attachment is rejected and recoverable | 1 |
| TOOLTIP-007 | Brief 007 | Popup with `<em>`, `<kbd>`, `<span>` and an arrow `<canvas>`. | Attaches; `getByRole('tooltip')` has the text. | chromium, firefox, webkit | TOOLTIP-007 inline text content is allowed | 1 |
| TOOLTIP-007 | Brief 007 (no focus) | Record `document.activeElement` through hover-open, focus-open, Escape, press-close and blur; then `Tab` from the trigger. | Unchanged at every step; Tab goes to the next element after the root, never into the popup. | chromium, firefox, webkit | TOOLTIP-007 no tooltip interaction moves focus | 1 |
| TOOLTIP-008 | Brief 008 | Hover (waiting), replace the fixture, `advance(5000)`; mount a replacement with the same ids. | No open and no request anywhere; `lateCallbacks` unchanged; the replacement hovered later waits its own full delay. | chromium, firefox, webkit | TOOLTIP-008 a removed waiting timer cannot open a replacement | 1 |
| TOOLTIP-008 | Brief 008 | Open, leave (grace pending), replace the fixture, `advance(5000)`; replacement open by focus. | The old close timer does nothing to the replacement. | chromium, firefox, webkit | TOOLTIP-008 a removed grace timer cannot close a replacement | 1 |
| TOOLTIP-008 | Brief 008 | Hover (waiting); `remove()` then re-append the same element; `advance(5000)`. | No open from the old timer; a new hover works normally. | chromium, firefox, webkit | TOOLTIP-008 reconnecting discards pending timers | 1 |
| TOOLTIP-008 | Brief 008 | Open, then reconnect; with and without `default-open`. | Popup closed after reconnect without `default-open`; reopened once with it; no stale hover or focus. | chromium, firefox, webkit | TOOLTIP-008 reconnecting resets visibility and flags | 2 |
| TOOLTIP-008 | Brief 008; direct attachment | `attachTooltip`, hover (waiting), `destroy()`, `advance(5000)`, `show()`. | Nothing opens; `show()` is a no-op. | chromium, firefox, webkit | TOOLTIP-008 a destroyed handle's timers and commands are inert | 1 |
| TOOLTIP-008 | Brief 008 races (both orders) | At exactly `delay` ms: leave in the same task before the timer fires; and the timer first, then leave. | Leave first: never opens. Timer first: opens, then closes after the grace; each with no duplicate request. | chromium, firefox, webkit | TOOLTIP-008 leave and open-timer race in both orders | 2 |
| TOOLTIP-009 | Brief 009; source warm-up | Two tooltips A and B. Hover A, open (500), leave A and `advance(100)` (closed). Hover B. | B opens at once (no advance); one request `{true, 'hover'}` for B. | chromium, firefox, webkit | TOOLTIP-009 the second tooltip opens at once while warm | 1 |
| TOOLTIP-009 | Source cool-down | As above but hover B after the cool-down: A closed at t, B hovered at t + 499, then at t + 500 (generated). | 499 after the hide: instant. 500 after: B waits the full delay. | chromium, firefox, webkit | TOOLTIP-009 the cool-down ends at {499, 500} ms | 2 |
| TOOLTIP-009 | Source `max(500, closeDelay)` | A with `closeDelay: 900`. B hovered 899 and 900 after A closed. | Instant at 899; waits at 900. | chromium, firefox, webkit | TOOLTIP-009 the cool-down follows a long closeDelay | 1 |
| TOOLTIP-009 | Source single tooltip | A open (hover). Hover B. | A closes at once (yield) with a change but no request; B opens (instantly if warm). Only one popup open at any time. | chromium, firefox, webkit | TOOLTIP-009 another tooltip's interaction yields the visible one | 1 |
| TOOLTIP-009 | Source | A open by hover; Tab to B. | A yields; B opens at once. | chromium, firefox, webkit | TOOLTIP-009 keyboard focus on another tooltip yields the visible one | 1 |
| TOOLTIP-009 | Brief 009 explicit | B `warmup: false` while warm. | B waits its full delay and A is not yielded by B's hover. | chromium, firefox, webkit | TOOLTIP-009 warmup false opts a tooltip out | 1 |
| TOOLTIP-009 | 4 rule 6 | B controlled, A uncontrolled and visible; hover B. | A stays open; B takes part in nothing. | chromium, firefox, webkit | TOOLTIP-009 controlled tooltips do not take part | 1 |
| TOOLTIP-009 | Brief 009 leaks | Read the ledger with two attached tooltips and a pending cool-down; remove the fixture. | While attached: exactly one `warmup` service and two subscriptions; after removal everything is back to baseline (the suite also checks). | chromium, firefox, webkit | TOOLTIP-009 the shared service is released with its last member | 1 |
| TOOLTIP-009 | K03 per document | A same-origin iframe loading `/build/elements/tooltip.js`; warm a tooltip in the top document, hover one in the frame. | The frame's tooltip waits its full delay: warm-up is per document. If a faithful frame probe cannot be built, record it as a gap rather than drop the case. | chromium, firefox, webkit | TOOLTIP-009 warm-up is per document | 1 |
| TOOLTIP-010 | Brief 010; SD-14 | Anchor mid-viewport (spacers); open with no placement option. | `data-ui-placement="bottom"`; popup's inline-start edge aligned with the trigger's; gap 6 ± 1 px. | chromium, firefox, webkit | TOOLTIP-010 default placement is bottom start | 1 |
| TOOLTIP-010 | Brief 010 | `placement` top, bottom, left, right (generated). | Resolved side as requested; centred on the cross axis (± 1 px); gap 6 ± 1. | chromium, firefox, webkit | TOOLTIP-010 placement {top, bottom, left, right} | 4 |
| TOOLTIP-010 | Brief 010 | `offset` 0 and 20. | Gap equals the offset (± 1). | chromium, firefox, webkit | TOOLTIP-010 offset sets the gap {0, 20} | 2 |
| TOOLTIP-010 | Brief 010 | Anchor at the top edge, `placement: 'top'`; with `shouldFlip: false`. | Flips to `bottom` and stays inside the viewport; with `shouldFlip: false` stays `top`. | chromium, firefox, webkit | TOOLTIP-010 flips by default and not with shouldFlip false | 2 |
| TOOLTIP-010 | Brief 010 arrow | Popup with an arrow part, side `top`. | Arrow `position: absolute`, `bottom: 100%`, `left` inside the popup, `data-ui-placement="top"`, `aria-hidden="true"`, `role="presentation"`; no `transform`. | chromium, firefox, webkit | TOOLTIP-010 the arrow follows the placement | 1 |
| TOOLTIP-010 | Brief 010 arrow | `arrowBoundaryOffset` 0 and 10 with the anchor at the popup's corner. | The arrow's edge distance is at least the offset. | chromium, firefox, webkit | TOOLTIP-010 arrowBoundaryOffset keeps the arrow off the edge | 2 |
| TOOLTIP-010 | Brief 010; K15 | `dir="rtl"` on an ancestor, `placement: 'bottom start'`. | The popup's right edge meets the trigger's right edge. | chromium, firefox, webkit | TOOLTIP-010 logical alignment follows direction | 1 |
| TOOLTIP-010 | Source `triggerRef` | `anchor` set to another element. | Placed against it. | chromium, firefox, webkit | TOOLTIP-010 anchor replaces the trigger as the placement target | 1 |
| TOOLTIP-011 | Shared rules 6 | Reserved unregistered tag with `.options = {delay: 100}` set before a subclass registers; connect. | Property recovered: opens at 100. | chromium, firefox, webkit | TOOLTIP-011 options assigned before upgrade are recovered | 1 |
| TOOLTIP-011 | Shared rules 6 | Popup appended after connection. | `data-ui-ready` goes `"false"` to `"true"`; no error reported. | chromium, firefox, webkit | TOOLTIP-011 a late popup attaches without error | 1 |
| TOOLTIP-011 | Conventions 6 | Two popups, then two triggers. | Reported and `"false"` for each; correcting recovers. | chromium, firefox, webkit | TOOLTIP-011 duplicate parts are reported and recoverable | 1 |
| TOOLTIP-011 | Conventions 4 | `.options = {delay: 100, trigger: 'focus'}` then `.options = {}`. | Second snapshot reverts to 500 and `hover`. | chromium, firefox, webkit | TOOLTIP-011 a complete snapshot reverts omitted options | 1 |
| TOOLTIP-011 | Shared rules 6 | Set `disabled` while open; read in the same task and a microtask later. | Closed by then with no request and exactly one change. | chromium, firefox, webkit | TOOLTIP-011 attribute changes reconcile without duplicate requests | 1 |
| TOOLTIP-011 | Shared rules 6 | `.options` `delay` 100 with attribute `delay="900"`; then change the attribute. | Property wins at first attach; the later attribute change wins afterwards. | chromium, firefox, webkit | TOOLTIP-011 option, attribute and default precedence | 1 |
| TOOLTIP-011 | Shared rules 5 | `show()` on an element not yet ready; then once ready. | No-op, then opens. | chromium, firefox, webkit | TOOLTIP-011 commands before readiness are inert | 1 |
| TOOLTIP-011 | Shared rules 3 | The same hover/focus scenario through `attachTooltip` on a plain `div`. | Same outcome as the element. | chromium, firefox, webkit | TOOLTIP-011 direct attachment and the element share one controller | 1 |
| TOOLTIP-012 | Shared rules 5 | Open; replace the fixture. | No `ui-open-change` after removal; popup gone; baseline (suite). | chromium, firefox, webkit | TOOLTIP-012 fixture replacement while open releases silently | 1 |
| TOOLTIP-012 | K28 | Disconnect and reconnect the same element after attributes were written. | Attributes restored on disconnect; the new attachment works; no duplicate listeners (one request per hover). | chromium, firefox, webkit | TOOLTIP-012 disconnect and reconnect | 1 |
| TOOLTIP-012 | Shared rules 5 | Second `attachTooltip` on an attached root. | Throws `tooltip is already attached`; the first keeps working. | chromium, firefox, webkit | TOOLTIP-012 duplicate attachment is rejected | 1 |
| TOOLTIP-012 | Shared rules 5 | `destroy()` twice; then `update`, `show`, `hide`, `refresh` on the dead handle. | No throw, no effect. | chromium, firefox, webkit | TOOLTIP-012 an obsolete handle is inert | 1 |
| TOOLTIP-012 | Shared rules 5 | Attach A, destroy, attach B on the same root; call `A.hide()` while B is open. | B stays open. | chromium, firefox, webkit | TOOLTIP-012 an old handle cannot touch a replacement | 1 |
| TOOLTIP-012 | 5.2 order | `attachPopover` directly on an attached tooltip's root. | Throws `popover is already attached`; after destroying in each order `data-ui-root` is absent. | chromium, firefox, webkit | TOOLTIP-012 the composed popover and root attributes clean up in any order | 1 |
| TOOLTIP-013 | Brief 013 | Two tooltips; hover and open A. | B has no `data-ui-state`, no `popover` open, no log entry; A's log is unaffected by B. | chromium, firefox, webkit | TOOLTIP-013 two instances are isolated | 1 |
| TOOLTIP-013 | Brief 013 nested | A tooltip trigger inside a `ui-popover` popup. Open both; Escape. | Tooltip closes, popover stays open; the popover's parts are not claimed by the tooltip. | chromium, firefox, webkit | TOOLTIP-013 a tooltip inside a popover popup is independent | 1 |
| TOOLTIP-013 | Brief 013 | After attach the host rewrites the popup `role` and sets its own inline `style` after a close. Destroy. | Host `role` and `style` survive. | chromium, firefox, webkit | TOOLTIP-013 destroy keeps later host writes (role, style) | 2 |
| TOOLTIP-013 | Brief 013 | Host sets `data-ui-state` on the root before attach, and changes it after. Destroy. | Original restored when unchanged; a later host write kept. | chromium, firefox, webkit | TOOLTIP-013 data-ui-state restore is conditional | 2 |
| TOOLTIP-014 | Brief 014 | The composite scenario (focus open, warm hop to a second tooltip, Escape, replace the fixture) run as pass 1 and pass 2 on the same page; ledger read before and after. | Both passes give the same observations; the ledger returns to its first recorded baseline. | chromium, firefox, webkit | TOOLTIP-014 composite scenario pass {1, 2} | 2 |
| TOOLTIP-014 | Brief 014 | The same steps in reversed order. | Same observations; baseline. | chromium, firefox, webkit | TOOLTIP-014 composite scenario in reverse order | 1 |
| TOOLTIP-101 | Legacy markup | The old React shape: popup `<span role="tooltip" popover="manual">`, trigger with `aria-describedby="tip"`, with no `ui-*` attributes. | Works as in 001; `aria-describedby` has one `tip`; nothing duplicated on destroy. | chromium, firefox, webkit | TOOLTIP-101 the legacy React markup keeps working | 1 |
| TOOLTIP-101 | Legacy `side`/`align` | `side: 'top', align: 'center'`; `'right', 'start'`; `'left', 'end'` (generated). | Resolved side and alignment as the legacy options asked. | chromium, firefox, webkit | TOOLTIP-101 legacy side and align {top center, right start, left end} | 3 |
| TOOLTIP-101 | B-08 | Popup with no `id`. | An id `ui-tooltip-<n>` is generated, referenced by the trigger, removed on destroy. | chromium, firefox, webkit | TOOLTIP-101 a missing popup id is generated and removed | 1 |
| TOOLTIP-102 | D-018 | `open: false`; hover, `advance(500)`. | One request `{true, 'hover'}`; popup stays closed. | chromium, firefox, webkit | TOOLTIP-102 controlled hover asks and waits | 1 |
| TOOLTIP-102 | D-018 | Host answers `open: true` after the request. | Opens at once; one change. | chromium, firefox, webkit | TOOLTIP-102 accepting a request opens | 1 |
| TOOLTIP-102 | D-018 | Host ignores the request; keep hovering `advance(5000)`; leave and hover again. | Stays closed; no repeat request while hovering; the next hover asks again. | chromium, firefox, webkit | TOOLTIP-102 an unanswered request leaves it closed | 1 |
| TOOLTIP-102 | D-018 | `open: true`; leave; `advance(100)`. | Request `{false, 'leave'}`; still visible until the host sets `false`, then closes. | chromium, firefox, webkit | TOOLTIP-102 controlled close asks and waits | 1 |
| TOOLTIP-102 | D-018 | `open: true`; Escape. | Request `{false, 'escape'}`; visible until accepted; the keydown was consumed. | chromium, firefox, webkit | TOOLTIP-102 controlled Escape is a request | 1 |
| TOOLTIP-102 | Rule 1 | `open: true` with no interaction. | Opens at once, no request, one change. | chromium, firefox, webkit | TOOLTIP-102 an initial controlled open needs no request | 1 |
| TOOLTIP-102 | Rule 1 | `open: true`; a script hides the popup; host re-assigns `open: true`; then `false`, `true`. | One change on the hide; the unchanged assignment does not reopen; the `false` then `true` edge reopens. | chromium, firefox, webkit | TOOLTIP-102 stale intent does not reopen a dismissed tooltip | 1 |
| TOOLTIP-102 | Shared rules 7 | `update()` from uncontrolled to `open: true`, and from controlled to `open: undefined`. | Each throws `TypeError`; state unchanged. | chromium, firefox, webkit | TOOLTIP-102 control mode cannot change (both directions) | 2 |
| TOOLTIP-102 | Uncontrolled cancel | A listener cancels `ui-open-request` for the open, and separately for the close. | Open cancelled: stays closed. Close cancelled: stays open. Neither sends a change. | chromium, firefox, webkit | TOOLTIP-102 cancelling an uncontrolled request keeps the state (open, close) | 2 |
| TOOLTIP-102 | Rule 3 | Controlled: the request listener assigns `open: true` synchronously; also a variant where it assigns then immediately `false`. | One show only in the first; the second ends closed; no obsolete commit. | chromium, firefox, webkit | TOOLTIP-102 a synchronous host answer wins over a stale commit | 2 |
| TOOLTIP-102 | Rule 2 | Controlled: hover, leave before the delay. | No request at all. | chromium, firefox, webkit | TOOLTIP-102 a hover that ends before the delay sends no request | 1 |
| TOOLTIP-103 | 3.3 | `show()` then `hide()` on an uncontrolled tooltip. | Opens at once with no request; stays open at `advance(5000)`; `hide()` closes at once. One change each. | chromium, firefox, webkit | TOOLTIP-103 show and hide are immediate | 2 |
| TOOLTIP-103 | 3.3 | `show()` while `disabled`. | Rejected; nothing opens. | chromium, firefox, webkit | TOOLTIP-103 show is refused while disabled | 1 |
| TOOLTIP-103 | `defaultOpen` | `default-open`. | Opens at attach with one change and no request; `update()` does not reapply it; a reconnect does. | chromium, firefox, webkit | TOOLTIP-103 defaultOpen applies once per attachment | 2 |
| TOOLTIP-103 | 3.3 controlled | Controlled `show()`. | Request `{true, 'command'}`; nothing opens until accepted. | chromium, firefox, webkit | TOOLTIP-103 controlled show is a request | 1 |
| TOOLTIP-103 | 3.1 `defaultOpen` | `show()`, then hover and leave the trigger. | The opened tooltip closes after the grace, like any other. | chromium, firefox, webkit | TOOLTIP-103 a commanded tooltip closes through the normal exits | 1 |
| TOOLTIP-104 | 3.1 validation | Direct `attachTooltip` and `update` with `delay: -1`, `delay: NaN`, `closeDelay: Infinity`, `trigger: 'click'`, `placement: 'middle'`, `onOpenRequest: 5` (generated). | `TypeError` naming the option; an invalid `update` leaves the previous behaviour in force. | chromium, firefox, webkit | TOOLTIP-104 invalid option {delay, NaN, closeDelay, trigger, placement, callback} | 6 |
| TOOLTIP-104 | Conventions 4 | Element attributes `delay="abc"`, `trigger="x"`. | Ignored; defaults apply. | chromium, firefox, webkit | TOOLTIP-104 invalid attributes are ignored | 1 |
| TOOLTIP-104 | D-038 | `.options = {delay: -5}` after a valid snapshot. | The setter throws; the previous snapshot stays in force. | chromium, firefox, webkit | TOOLTIP-104 a refused snapshot is restored | 1 |
| TOOLTIP-104 | Boundaries | `delay: 0` and `0.5`; `closeDelay: 0`. | Accepted. | chromium, firefox, webkit | TOOLTIP-104 zero and fractional delays are valid | 1 |
| TOOLTIP-105 | K24 | A `beforetoggle` handler starts an animation on open and close; hover open a single (cold) tooltip. | `data-ui-transition="entering"` while it runs, gone when finished; `"exiting"` on close likewise. | chromium, firefox, webkit | TOOLTIP-105 a cold open and close project the presence phases | 2 |
| TOOLTIP-105 | Source `shouldSkipAnimation` | The same animations; A open then B opened while warm. | B shows no `data-ui-transition`; A, yielded, shows no `exiting`. | chromium, firefox, webkit | TOOLTIP-105 a warm swap skips the animation | 1 |
| TOOLTIP-106 | P-bounds; popover A-8 | Open by hover inside a scrolling ancestor; scroll it. | Request `{false, 'scroll'}`; closed; no reopen while the pointer stays. | chromium, firefox, webkit | TOOLTIP-106 an ancestor scroll closes the tooltip | 1 |
| TOOLTIP-106 | popover A-8 | Document scroll while open. | Same. | chromium, firefox, webkit | TOOLTIP-106 a document scroll closes the tooltip | 1 |
| TOOLTIP-106 | Anchor loss | The trigger is hidden (`hidden`) or scrolled out of its clipping ancestor while open. | Closes with no request; one change; suppressed while the pointer stays. | chromium, firefox, webkit | TOOLTIP-106 an anchor that is lost closes without a request | 1 |
| TOOLTIP-106 | 6.1 `waiting` | Scroll while still waiting. | The open still happens at the delay (the scroll listener exists only while visible). | chromium, firefox, webkit | TOOLTIP-106 scrolling before the delay does not cancel the open | 1 |
| TOOLTIP-107 | D-018, rule 4 | `popup.showPopover()` from a script on a closed tooltip. | Refused: stays closed; no change, no request. | chromium, firefox, webkit | TOOLTIP-107 a script cannot open the popup directly | 1 |
| TOOLTIP-107 | Native authority | Open by hover; a script calls `hidePopover()`; `advance(5000)`. | One change; no reopen while the pointer stays; leave and re-enter opens after the delay. | chromium, firefox, webkit | TOOLTIP-107 an external hide is observed and suppresses | 1 |
| TOOLTIP-107 | Measured fact 1 | Open; in one task `hidePopover(); showPopover()`. | No change event; Escape still closes it (the machine is in step). | chromium, firefox, webkit | TOOLTIP-107 coalesced external toggles leave state unchanged | 1 |
| TOOLTIP-107 | Measured fact 4 | Remove the popup element while open. | No event; the element returns to unready; listeners released (suite baseline). | chromium, firefox, webkit | TOOLTIP-107 removing the popup while open is silent | 1 |
| TOOLTIP-107 | 3.3 order | Hover open with a log of requests, changes and `toggle`. | Order: request, native open, change. | chromium, firefox, webkit | TOOLTIP-107 notification order for an opening | 1 |
| TOOLTIP-108 | K29 | Observe the root's `data-ui-state` through closed, open, disabled. | none; `open`; `disabled`; never both. | chromium, firefox, webkit | TOOLTIP-108 root state tokens | 1 |
| TOOLTIP-108 | 5.1 | Popup attributes closed and open. | `role="tooltip"`, `popover="manual"`, `data-ui-trigger` (the value C-03 allows), `data-ui-placement` only while open. | chromium, firefox, webkit | TOOLTIP-108 popup projections | 1 |
| TOOLTIP-108 | Brief: no `aria-expanded` | Trigger attributes while open. | Only `aria-describedby` was written; no `aria-expanded`, `aria-controls`, `aria-haspopup`, `popovertarget`, `disabled`. | chromium, firefox, webkit | TOOLTIP-108 the trigger carries no disclosure attributes | 1 |
| TOOLTIP-108 | Shared rules 10 | `data-ui-activity` and `data-ui-result`. | Never present. | chromium, firefox, webkit | TOOLTIP-108 no activity or result projection | 1 |
| TOOLTIP-108 | Style ownership | Open and close with the arrow; read inline styles. | Only 5.8's properties were written; all removed on close; the suite's allowlist passes. | chromium, firefox, webkit | TOOLTIP-108 only functional geometry is written and restored | 1 |
| TOOLTIP-109 | Source focus visibility | `pointerPress` on the trigger with `shouldCloseOnPress: false`; no hover movement afterwards. | The click focus does not open a tooltip through focus (no request `{.., 'focus'}`). | chromium, firefox, webkit | TOOLTIP-109 click focus does not open | 1 |
| TOOLTIP-109 | Virtual modality | `trigger.focus()` with no prior input. | Opens at once. | chromium, firefox, webkit | TOOLTIP-109 programmatic focus opens | 1 |
| TOOLTIP-109 | Keyboard modality hover | Press `Shift`, then move the real mouse onto the trigger. | Hover starts at the movement; opens at the delay. | chromium, firefox, webkit | TOOLTIP-109 a real movement after a key press qualifies | 1 |
| TOOLTIP-109 | U-2; G-03 | Press a key; dispatch only a synthetic `pointerenter` (mouse) with no movement; `advance(5000)`; then a real movement. | No open from the enter alone; the real movement then starts the delay. Labelled simulation. | chromium, firefox, webkit | TOOLTIP-109 an enter with no movement under keyboard modality does not qualify (simulation) | 1 |
| TOOLTIP-109 | Unknown pointer | Synthetic `pointerenter` with an empty `pointerType`. | Ignored. | chromium, firefox, webkit | TOOLTIP-109 an unknown pointer type is not a hover (simulation) | 1 |
| TOOLTIP-109 | Source focus after press | Click an unrelated element, then Tab to the trigger. | Opens at once (keyboard modality). | chromium, firefox, webkit | TOOLTIP-109 Tab after a pointer press qualifies | 1 |
| TOOLTIP-113 | Conventions 1 | `npx tsc -p tsconfig.json --noEmit` and the Biome check, with `react/tooltip.tsx` and `react/instant.tsx` narrowed to the legacy options. | Compiles; the React `Tooltip` and `Instant` render the same markup and keep their five options. Non-browser evidence. | none | TOOLTIP-113 (tsc and biome, no browser case) | 0 |

## 9. Assignment boundary

Allowed files (from `assignments-tooltip.json`):

* `packages/design-system/src/behaviours/tooltip/` (more files allowed: `index.ts`, `machine.ts` for T and Q, `options.ts`)
* `packages/design-system/src/elements/tooltip.ts`
* `packages/design-system/tests/browser/tooltip.spec.js`
* `packages/design-system/docs/components/tooltip.md`
* `packages/design-system/docs/implementation/contracts/tooltip.md`
* `packages/design-system/docs/implementation/reports/tooltip.json`
* `packages/design-system/src/react/tooltip.tsx` and `src/react/instant.tsx` (bounded compatibility edits only)

Forbidden: everything in `forbiddenSharedPaths`, including `src/internal/` (so C-01 and C-02 must be integrated before the matching code compiles, and `src/internal/position.ts` stays untouched; the legacy tooltip stops using it), `src/elements/base.ts`, `tests/browser/support/`, `src/behaviours/popover/` (C-03), `package.json` files, `src/index.ts`, and the rest of `docs/implementation/`. The Tooltip section of `packages/design-system/docs/contracts.md` is replaced by the orchestrator at integration.

React adapters. `src/react/tooltip.tsx` keeps rendering the same markup and using `useController(attachTooltip, options)`; `useController` already refuses `open`. The only expected edit narrows the prop type so the new options do not become new React API: `TooltipProps` extends `Pick<TooltipOptions, 'hoverDelay' | 'leaveDelay' | 'disabled' | 'side' | 'align'>`, and `Instant`'s `tooltipOptions` takes the same `Pick` (as popover C-16). The React-rendered `aria-describedby={id}` is already present when the controller attaches, so the controller records "not contributed" and leaves it (5.7); an unmount therefore does not strip React's own attribute.

Commands (from the worktree root, after `ln -s /Users/andy/dev/keel/node_modules node_modules`):

```sh
cd <worktree>/packages/design-system
npm run build:browser
KEEL_TEST_PORT=43252 KEEL_TEST_OUTPUT=test-results/tooltip npx playwright test -c playwright.config.js tests/browser/tooltip.spec.js --workers=1 --project=chromium
KEEL_TEST_PORT=43252 KEEL_TEST_OUTPUT=test-results/tooltip npx playwright test -c playwright.config.js tests/browser/tooltip.spec.js --workers=1
npx tsc -p tsconfig.json --noEmit
npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/tooltip src/elements/tooltip.ts tests/browser/tooltip.spec.js
```

Evidence outputs: the spec, `docs/components/tooltip.md` (consumer documentation, including the migration notes for B-01 to B-14), `reports/tooltip.json` in the `templates/worker-report.json` shape, and the passing three-engine run with one Playwright worker.

Blocked or contract-dependent items at dispatch: **C-01** (warm-up service) blocks TOOLTIP-009 and the warm-up rows of 105, with the private-module fallback in 6.4; **C-02** (reason names) blocks nothing at runtime but is needed for the types to compile unchanged; **C-03** (`data-ui-trigger` value) has the stated fallback.

## 10. Differences and approval

The worker cannot approve any of these. Authority is "proposed" until the orchestrator decides.

### Source differences

| ID | Difference | Why | Cases |
| --- | --- | --- | --- |
| SD-01 | Controlled `isOpen` is host intent plus `ui-open-request`, with actual visibility reported by `ui-open-change` (D-018); `onOpenChange` is split into the two | Native visibility authority | 102 |
| SD-02 | The trigger carries the `aria-describedby` token for the whole attachment (source: only while open) | The legacy behaviour; lets assistive technology offer the description on focus (P-05) | 006 |
| SD-03 | Pointer departure does not close while keyboard focus remains; blur does not close while the pointer still hovers (source closes in both) | A focused user should not lose the tooltip to a mouse movement, nor a hovering user to a blur (P-04) | 004, 001 |
| SD-05 | The tooltip's own `isOpen`/`defaultOpen` and the trigger's are one option on one element | One root | 102 |
| SD-06 | `disabled` also vetoes `show()` and a controlled open (source: interaction only) | Matches the popover's disabled semantics (P-03) | 002, 103 |
| SD-07 | Escape also calls `preventDefault()` (source: `stopPropagation()` only) | Cancels a modal dialog's native `cancel`; the source has no native dialog | 005 |
| SD-08 | Warm-up and the single-visible-tooltip rule are per document through a service, with an opt-out; controlled tooltips are excluded (source: module globals) | Shared rules 5 | 009 |
| SD-09 | No portal; the popup is a DOM descendant in the top layer | Conventions: ordinary controllers do not portal | 010 |
| SD-14 | Default placement `bottom start` (legacy) rather than `top` (source) | P-02 | 010, 101 |
| SD-15 | `offset` and `containerPadding` use the popover's themed defaults (6 and 8), not 0 and 12 | Shared with the popover | 010 |
| SD-16 | `data-ui-placement`, `data-ui-transition` replace `data-placement`, `data-entering`, `data-exiting` | Keel state vocabulary (D-015) | 108 |
| SD-17 | `isEntering`/`isExiting` cannot be forced by the host and `shouldSkipAnimation` has no readout | Presence is derived from running animations | 105 |
| SD-18 | `scrollRef`, `shouldUpdatePosition`, `maxHeight`, `boundaryElement` and `getTargetRect` are not exposed (not in `TooltipProps` either) | Source parity | 010 |

### Proposals (need a decision)

| ID | Proposal | Recommendation |
| --- | --- | --- |
| P-01 | Defaults `delay` 500 and `closeDelay` 100 (the Keel values the brief says to retain) instead of the source's 1500 and 500. The cool-down stays `max(500, closeDelay)`. | Keep the Keel values. The brief and `contracts.md` both fix them. |
| P-02 | Default placement `bottom start` (legacy) instead of the source's `top`. | Keep the legacy default (non-breaking, and the popover made the same choice); `placement: 'top'` is one option away. |
| P-03 | `disabled` vetoes every way of opening, including `show()` and a controlled `open: true`. | Accept; it matches the popover. |
| P-04 | Blur closes at once (legacy: after `leaveDelay`); neither pointer departure nor blur closes while the other interaction remains. | Accept. |
| P-05 | Keep the permanent `aria-describedby` token. | Accept. |
| P-06 | A script's direct `showPopover()` on the popup is refused. | Accept; the alternative (accept it as an external open) needs another machine path and gives a tooltip no initiator to end it. |
| P-07 | Local hover gate (Q) because `modality.ts` does not record pointer movement. | Accept; a shared change (MN-04) was declined. |
| P-08 | Invalid option values throw `TypeError` (legacy ignored them), including negative delays. | Accept. |
| P-09 | A missing popup `id` is generated. | Accept. |
| P-10 | `warmup: false` opt-out; controlled tooltips take no part. | Accept. |
| P-11 | `defaultOpen` leaves the tooltip open until one of the normal exits happens. | Accept. |
| P-12 | `hover.ts` is not consumed: `towardsSubmenu` has no top or bottom form, so the departure grace is the only transit rule. | Accept, or extend `towardsSubmenu` with a vertical form later. |

### Breaking changes from the legacy Keel tooltip

| ID | Old behaviour | New behaviour | Cases |
| --- | --- | --- | --- |
| B-01 | Options `hoverDelay` and `leaveDelay` | Still accepted as deprecated aliases of `delay` and `closeDelay`; defaults unchanged | 101, 001 |
| B-02 | Blur waited `leaveDelay` | Blur closes at once (P-04) | 001 |
| B-03 | Any `focus` event opened, including a click's | Only keyboard or virtual focus opens; click focus does not | 109 |
| B-04 | A press did nothing | `pointerdown` or any `keydown` on the trigger closes and suppresses (`shouldCloseOnPress`) | 002 |
| B-05 | Any non-touch `pointerenter` opened | `mouse` and `pen` only, and the keyboard-modality gate (5.3) | 109 |
| B-06 | Many tooltips could be open; each waited its own delay | One visible tooltip per document; the next opens at once during the cool-down | 009 |
| B-07 | Positioned by `internal/position.ts` (`positionPopup`) | Positioned by the shared service through the popover: flipping, shifting, longhand styles, themed lengths; the tooltip closes on an ancestor or document scroll; an anchor that is lost closes it | 010, 106 |
| B-08 | Attachment threw without a popup `id` | An id is generated | 101 |
| B-09 | `aria-describedby` restored by whole value or left stale | Token-wise restore (5.7) | 006 |
| B-10 | Invalid options ignored | `TypeError` (P-08) | 104 |
| B-11 | `show()` and `hide()` on the element were no-ops (they called methods the controller lacked) | They work, immediately (3.3) | 103 |
| B-12 | No public state | Root `data-ui-state` (`open`, `disabled`), popup `data-ui-placement`, `data-ui-transition`, `data-ui-trigger`, and `ui-open-request`/`ui-open-change` events | 108, 102 |
| B-13 | `ui-tooltip` observed `value` and `input-value` | Those attributes are no longer observed; `disabled` and `default-open` are kept | 011 |
| B-14 | A tooltip's popup had `popover="manual"` written by the tooltip | Written by the composed popover (same value) | 108 |

## 11. Contract issues for the orchestrator

Each issue gives the exact interface, the fallback the worker implements if declined, and the requirements affected.

**C-01 Warm-up service (K03).** There is no warm-up or cool-down service in `src/internal/`. Proposed `src/internal/warmup.ts` with exactly the interface and machine in 6.4 (`WARMUP_COOLDOWN_MS`, `WarmupMember`, `WarmupHandle`, `joinWarmup(scope, doc, member)`), per document, counted as one `services` entry plus one `subscriptions` entry per member and one `timers` entry for the cool-down. Fallback: the same module under `behaviours/tooltip/warmup.ts`, private to the family; `preview-trigger` could not share it. Affects 009, 105.

**C-02 Open reasons.** `OPEN_REASONS` in `overlay.ts` lacks the tooltip's reasons. Proposed: add `'hover'`, `'focus'`, `'leave'`, `'blur'`, `'press'` to the registry union (the popover's `OpenReason` widens with it; its behaviour is unchanged). Fallback: a tooltip-local `TooltipOpenReason` union with the same names, unregistered. Affects 001, 002, 102.

**C-03 `data-ui-trigger` value `tooltip`.** Proposed: add `'tooltip'` to `STATE_EXTENSIONS['data-ui-trigger']` in `state.ts` and to `TRIGGER_TYPES` in `behaviours/popover/options.ts` (decision D-033 lists the closed vocabulary). Fallback: the tooltip passes no `triggerType` and the popup carries `data-ui-trigger="popover"`; TOOLTIP-108 asserts `popover`. Affects 108.

**C-04 Evidence outside the slice.** The hover, focus, press, Escape and warm-up behaviour comes from `useTooltipTrigger.ts`, `useTooltip.ts` and `useTooltipTriggerState.ts`, which are not in the slice. Please confirm that evidence is acceptable (as for popover C-07).

**C-05 Trusted touch.** TOOLTIP-003 needs `contextOptions: { hasTouch: true }` on the file's context. Please confirm the worker may set it in the spec's `componentFile` call; the fallback is the simulation-only form with G-02 recorded for all three engines.

**C-06 Escape and `hideOutside`.** The tooltip's capture-phase Escape listener sits outside `overlay.ts`'s modal stack. A tooltip inside a modal dialog works because `preventDefault()` at the document stops the dialog (modal contract N-5), but any future family that relies on `isTopmostModal` for Escape would not see the tooltip. Recorded for awareness; no action requested unless the orchestrator wants the stack to learn about non-modal owners.

## 12. Status

Draft for review. `contract-ready` is not set. After the orchestrator resolves C-01 to C-06 and decides P-01 to P-12, I will implement against the frozen text and produce the spec, the documentation and the report. The matrix has not been run; no browser evidence exists yet.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit 50fffc0. These amendments override anything above that conflicts with them.

- **A-1 (C-01).** Approved: tooltip owns the shared per-document warm-up service `src/internal/warmup.ts` (added to your allowed paths) with the proposed interface; it is frozen once integrated.
- **A-2 (C-02, C-03).** Implemented centrally (decision D-064): `OPEN_REASONS` includes `hover`, `focus`, `leave`, `blur`, `press`; `data-ui-trigger` and popover `TRIGGER_TYPES` include `tooltip`.
- **A-3.** C-04, C-05 (`hasTouch: true` on the file context) and C-06 are confirmed.
- **A-4.** P-01 (Keel defaults 500 ms / 100 ms) and P-02 (`bottom start`) keep Keel's documented defaults as recorded differences; P-03 to P-12 are accepted as orchestrator-classified decisions; SD-01 to SD-18 and B-01 to B-14 are recorded.
- **A-5.** Measure U-1 to U-5 first and return a contract issue if one fails. Use `pointerPress`/`pointerPressAt` (D-047) and the controlled clock. Before implementing: delete your untracked draft, merge the integration branch and confirm the hash.

## Orchestrator correction (revision 2)

Recorded at integration of `ca1193f`, after reviewing the worker's three notes.

- **A-R2-1 (controlled intent withdrawn mid-show).** Accepted. In controlled mode, when the host answers an open request with `open: true` and then synchronously with `open: false`, the `closed | OBSERVED(open)` row also hides the popup again once the host's settled intent is `false`. The frozen table did not say this; without it the popup stayed natively open while the host's value was closed, which breaks the controlled-value guarantee (K07).
- **A-R2-2 (TOOLTIP-008).** Accepted. After a fixture replacement or reconnect, a pointer already resting over the new trigger is a genuine new hover in engines that re-dispatch pointer events (Firefox does). The requirement is "the old warm-up or delay timer never opens the new tooltip", not "the tooltip never opens".
- **A-R2-3 (TOOLTIP-106).** Accepted as an evidence boundary. Anchor loss is proved by removing the custom `anchor` element and by clipping. The shared positioning service raises no event when the trigger becomes `display: none`, so that variant is not claimed; it is recorded with the popover's anchor-loss boundary.
