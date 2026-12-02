# Group implementation contract

Status: **drafting (Phase A, revision 2)**. This is the worker's proposed contract. It is not frozen. **OD-n** items are orchestrator decisions and **CI-n** items are proposed shared-service changes. None of them has been approved, and the worker has not changed any shared file.

## Identity and authority

| Item | Value |
| --- | --- |
| Family ID | `group` |
| Public name | Group (React Aria Components `Group`) |
| Owned parts | `Group` |
| Tag | `ui-group` (enhanced form; the native form needs no element) |
| Behaviour entry | `src/behaviours/group/index.ts`, export `attachGroup(root, initial = {})` |
| Element entry | `src/elements/group.ts`, class `UiGroupElement`, `register('ui-group', UiGroupElement)` (same shape as `src/elements/checkbox-group.ts`, which exports `UiCheckboxGroupElement`) |
| Browser spec | `tests/browser/group.spec.js` (new file; the family has none yet) |
| Contract revision | 1 draft, revised once in Phase A |
| Assignment hashes | conventions `87e11f8f…`, shared rules `4874624c…`, browser tests `f58627c7…`, brief `9f8b515b…` (from `assignments-group.json`) |
| Base commit | `53c67ac8a1c00658341e584eb67007e7c06bd5ca` |
| Pinned Adobe source | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source files read in full | `packages/react-aria-components/src/Group.tsx`; `packages/react-aria/src/interactions/useHover.ts`; `packages/@react-aria/interactions/src/useFocusWithin.ts`; `packages/react-aria/src/focus/useFocusRing.ts`; `packages/@react-aria/interactions/src/useFocusVisible.ts`; `packages/react-aria-components/test/Group.test.tsx` |
| Slice and catalogue | `docs/implementation/slices/group.json` (`GroupProps`, `GroupRenderProps`, `GroupContext`, 295 referenced field records); `docs/component-kit/reference/react-aria-audit.md` lines 505, 686, 1182, and source note C18 (line 1545) |
| Dependencies | Shared foundation only: `src/internal/controller.ts` (`lifetime`, `owned`, `part`), `src/internal/state.ts` (`projectTokens`, `projectExtension`), `src/internal/modality.ts` (K04, `observeModality`), `src/internal/scope.ts`, `src/internal/machine.ts`, `src/elements/base.ts`. No integrated family dependency. |
| Implementation level | Level 2 (declarative native markup) for the plain form; level 3 (native enhancement with one bounded controller) for the enhanced form. Group is not a composite and has no value. |

Group is a boundary around related controls. It has no value, no selection, no network state and no keyboard navigation. It exposes the group's role and name, projects three conditions that belong to the group as a whole (disabled, read-only and invalid), and lets styling see whether focus is inside. It never reaches into its children. The central rule is in the source: the group's disabled state is not propagated (`Group.tsx` lines 106 to 109 derive the flags, and nothing passes them to children). GROUP-003 tests that rule.

## Public anatomy

There are three supported forms. They share one controller.

**Form A: native markup (level 2, no script).** Enough for a static labelled group.

```html
<div role="group" aria-label="Date controls">
  <input aria-label="Date">
  <button type="button">Choose date</button>
</div>
```

Without script the group has role and name but no projected state tokens.

**Form B: enhanced element (level 3).** The element is the group box. It is light DOM: host-authored children, never rendered or moved by the controller.

```html
<ui-group role="region" aria-label="Billing address" disabled>
  <input aria-label="Street">
  <input aria-label="Postcode">
</ui-group>
```

```html
<script type="module">
  import '/build/elements/group.js';
  const group = document.querySelector('ui-group');
  group.options = { invalid: true }; // optional; set before connection if wanted
</script>
```

`role` is a native attribute, not an option (OD-8). The controller writes `role="group"` only when the host has written none.

**Form C: direct attachment (level 3, used by composing families).** A composer attaches the same controller to an element it owns.

```html
<div role="group" aria-label="Date controls" data-ui-part="group">
  <input aria-label="Date">
  <button type="button">Choose date</button>
</div>
```

```html
<script type="module">
  import { attachGroup } from '/build/behaviours/group.js';
  const handle = attachGroup(document.querySelector('[data-ui-part="group"]'), { readOnly: true });
  handle.update({ disabled: true }); // complete snapshot; omitted fields take their defaults
  handle.refresh();                  // reconcile DOM changes now (also re-reads role and name)
  handle.destroy();                  // idempotent
</script>
```

**Options.** A complete snapshot of three optional booleans: `disabled`, `readOnly`, `invalid`. Each is `undefined` (absent), `true` or `false`. Any other type throws `TypeError` in direct attachment and in `update`. The element maps the attributes `disabled`, `readonly` and `invalid` (boolean presence) to these options, following the scalar-attribute rule in the conventions.

**Fallback to ARIA (source parity).** When `disabled` is `undefined`, the group is disabled if its element has `aria-disabled` with a value other than `"false"`. The same rule applies to `invalid` with `aria-invalid`. This is `Group.tsx` lines 108 and 109: `isDisabled ??= !!props['aria-disabled'] && props['aria-disabled'] !== 'false'`. An explicit option always wins. The controller does not write either ARIA attribute (see OD-6).

**Missing and invalid structure.** There are no required parts. The only invalid structures are an unsupported `role` value (anything except `group`, `region`, `presentation`) and a `region` without a usable accessible name. A direct attachment throws `GroupStructureError` for either. The element waits or reports as described in the element section.

**Region name rule.** A usable name is an `aria-label` that is non-empty after trimming, or an `aria-labelledby` whose referenced elements include at least one in the same document with non-empty trimmed text. This rule comes from the brief, not from the source: `Group.tsx` does not enforce a name (SG-9). The controller reads `aria-labelledby` and never writes it, so no ARIA reference list is written by this family and `life.tokens` (D-068) does not apply. If OD-6 or any future write adds a reference list, it must use `life.tokens`.

**Instance boundary.** The element tag starts with `ui-`, so `isInstanceRoot` treats it as a boundary (`src/internal/controller.ts`). A composer's `owned()` query therefore excludes parts inside a `ui-group`. A composer must not wrap its own parts in `<ui-group>`.

## Composition contract (what a composing family may rely on)

The first composer is `number-field`. Its anatomy is `<div data-ui-part="group">` containing decrement, input and increment controls (`docs/component-kit/components/number-field.md`, lines 20 to 35). What it may and may not rely on:

1. **Markup.** A composer may use a plain `<div>` with `data-ui-part="group"` and `role="group"`. Its own `part()` and `owned()` queries find parts inside it, because a plain `div` without `data-ui-root` is not a boundary.
2. **No element around parts.** A composer must not use `<ui-group>` around its own parts.
3. **No effect on children.** Group never disables, labels, focuses or otherwise changes its descendants. A composer that wants its steppers disabled must disable them itself. It must not rely on the group.
4. **Projected conditions.** A composer that needs disabled, read-only or invalid projected on the group part has two routes:
   - **Route 1 (available now):** write the group tokens from its own lifetime. `projectTokens` merges contributions from several lifetimes on one element (D-056), so the composer's tokens and the group tokens union cleanly. This repeats about ten lines of logic.
   - **Route 2 (needs CI-1):** attach `attachGroup` to the group part. Without CI-1 this writes `data-ui-root="group"`, which hides the composer's parts from its own queries.
5. **Focus.** Focus-within is native (`:focus-within`). Focus-visible within is the extension `data-ui-focus-visible`, and it is correct only with CI-3 (see the focus section).
6. **Hover.** Native `:hover`. No event is dispatched.
7. **Name.** The composer labels its group with `aria-labelledby` pointing at its own label part, as the number-field anatomy implies.
8. **Events.** The group dispatches no `ui-*` event (see OD-9).

## API mapping

Each behavioural member has its own row. Native attribute groups are listed with their allowed set and exceptions. Requirement IDs refer to the matrix below.

### Behavioural members

| Source member | Keel surface | Type and allowed values | Default | Initial, update and reset | Owner and reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GroupProps.isDisabled` (`Group.tsx` 61 to 80) | option `disabled`; attribute `disabled` (presence) | `boolean` | `undefined` (falls back to `aria-disabled`, see below) | Initial from the option, then attribute. `update` replaces the snapshot, so an omitted `disabled` falls back again. No reset. | Host writes option or attribute. Controller projects token `disabled`. No ARIA write (source does not write `aria-disabled`). | 003, 036, 060, 062 | Source parity (SG-1, SG-2). |
| `GroupProps.isInvalid` (line 82) | option `invalid`; attribute `invalid` (presence) | `boolean` | `undefined` (falls back to `aria-invalid`) | As above. | Controller projects token `invalid`. No ARIA write. | 003, 061, 015 | Source parity. |
| `GroupProps.isReadOnly` (line 84) | option `readOnly`; attribute `readonly` (presence) | `boolean` | `false` | As above; no fallback exists in the source. | Controller projects token `readonly`. No ARIA: the source writes `data-readonly` only (line 134). | 003, 014 | Source parity, token form (SG-12). |
| `aria-disabled` used as a prop fallback (`Group.tsx` line 108) | host attribute read only | `"true"` disables; `"false"` or absent does not | n/a | Read at attach and on the observed mutation. | Host-authored; never written by the controller. | 060, 063 | Source parity. |
| `aria-invalid` used as a prop fallback (line 109) | host attribute read only | as above | n/a | as above | Host-authored. | 061 | Source parity. |
| `GroupProps.role` (line 93; written at line 127 as `props.role ?? 'group'`) | native attribute `role` | `group`, `region`, `presentation`; other values throw in direct attachment and are unready on the element | `group` | Controller writes `group` only when the attribute is absent, owned and restored on destroy. The element observes `role` for probes. Direct attachment re-reads it on `refresh()`. | Host writes; controller writes only the default. | 001, 049, 050, 006 | Source parity in effect. The attribute replaces the prop (OD-8). |
| `AriaLabelingProps` (`aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`) | native attributes | strings | absent | Host-authored. Read for the region name rule; never written. | Host. | 001, 002, 051, 052 | Native equivalent. |
| `GroupProps.onHoverStart`, `onHoverEnd`, `onHoverChange` (`HoverEvents`) | native `pointerenter` and `pointerleave` on the host (the `pointerType` is on the event) | native events; no `hoverstart` detail object | n/a | Native events are not gated by `disabled` and touch is not excluded (SG-5). | Platform. No owner. | 025, 026 | Native equivalent; compatibility difference (SG-5). |
| `HoverProps.isDisabled`, shadowed by `GroupProps.isDisabled` (`useHover.ts` line 237) | none | n/a | n/a | The source ends an active hover when `isDisabled` becomes true. Keel has no hover tracking, so nothing is ended. | n/a | 026 | Compatibility difference (SG-5). |
| `GroupRenderProps.isHovered` (`data-hovered`, line 129 region) | native `:hover` | CSS pseudo-class | n/a | Matches while any descendant is under the pointer, including while disabled. | Platform. No token: `hovered` is not in `STATE_TOKENS`. | 024, 026, 059 | Native equivalent (SG-5). |
| `GroupRenderProps.isFocusWithin` (`data-focus-within`, line 129) | native `:focus-within` | CSS pseudo-class | n/a | Native. No aggregate focus event. | Platform. | 009, 010, 059 | Native equivalent (SG-6). |
| `GroupRenderProps.isFocusVisible` (`data-focus-visible`, line 131 region) | extension `data-ui-focus-visible="true"` on the root (registered in `STATE_EXTENSIONS`, owner shared modality) | `true` or absent | absent | Derived from the focus state and the focus-visible rule. | Controller, through `projectExtension`. | 008, 053 to 058 | Implement (SG-7). |
| `GroupRenderProps.isDisabled` (`data-disabled`) | token `disabled` in `data-ui-state` | token | absent | As `isDisabled` above. | Controller, through `projectTokens`. | 012 | Implement (SG-12). |
| `GroupRenderProps.isInvalid` (`data-invalid`) | token `invalid` in `data-ui-state` | token | absent | As `isInvalid` above. | Controller. | 015 | Implement (SG-12). |
| `data-readonly` (line 134; not in `GroupRenderProps`) | token `readonly` in `data-ui-state` | token | absent | As `isReadOnly`. | Controller. | 014 | Implement (SG-12). |
| `GroupProps.slot` (`SlotProps`) | none | n/a | n/a | Slot props are a React context mechanism. | n/a | none | Framework-only. |
| `GroupProps.children` (`RenderProps`) | light DOM children | host content | n/a | Never rendered, cloned or moved. Function children are React-only. | Host. | 005 | Host-owned content. |
| `GroupProps.className` (default `react-aria-Group`, `RenderProps`) | host `class` attribute | host string | none | The controller writes no class. | Host. | 064 | Appearance: excluded (SG-11). |
| `GroupProps.style` (`StyleRenderProps`) | host `style` attribute | host declarations | none | The controller writes no style. | Host. | 064 | Appearance: excluded (SG-11). |
| `GroupProps.render` (`DOMRenderProps`) | none | n/a | n/a | React element replacement. | n/a | none | Framework-only. |
| `GroupProps.ref` (`forwardRef` to `HTMLDivElement`) | element reference | n/a | n/a | The host already has the element. | n/a | none | Framework integration. |
| `GroupContext` (`ContextValue`) | none | n/a | n/a | React context. | n/a | none | Framework-only. |
| `DOMProps.id` | native `id` | string | absent | Host-authored; never generated. | Host. | none | Native equivalent. |

### Native attribute groups (host-authored, passed through)

These come from `HTMLAttributes<HTMLElement>` (through `GroupProps`, where `'children' | 'className' | 'style' | 'render' | 'role' | 'slot'` are omitted). In Keel each is a native attribute or listener on the host. The controller reads or writes none of them, except where a row above names an owned exception.

| Group | Members (React name → native form) | Keel surface | Disposition |
| --- | --- | --- | --- |
| Global HTML attributes | `accessKey`, `autoCapitalize`, `contentEditable`, `contextMenu`, `dir`, `draggable`, `enterKeyHint`, `hidden`, `id`, `inert`, `inputMode`, `lang`, `nonce`, `part`, `exportparts`, `is`, `spellCheck`, `tabIndex`, `title`, `translate`, `unselectable`, `popover`, `popoverTarget`, `popoverTargetAction` | Native attributes; React camelCase lower-cased | Native equivalent. |
| Microdata and RDFa | `about`, `content`, `datatype`, `inlist`, `itemID`, `itemProp`, `itemRef`, `itemScope`, `itemType`, `prefix`, `property`, `rel`, `resource`, `rev`, `typeof`, `vocab`, `autoCorrect`, `autoSave`, `color`, `radioGroup`, `results`, `security` | Native attributes (`itemid`, `itemprop`, `itemscope`, and so on) | Native, host-authored. |
| Other ARIA attributes | every other `aria-*` member of `AriaAttributes` (for example `aria-activedescendant`, `aria-busy`, `aria-controls`, `aria-current`, `aria-description`, `aria-errormessage`, `aria-flowto`, `aria-haspopup`, `aria-hidden`, `aria-keyshortcuts`, `aria-live`, `aria-owns`, `aria-relevant`, `aria-roledescription`) | Native attributes | Host-authored, with no Group behaviour attached. |
| Form and React-only props | `defaultChecked`, `defaultValue`, `suppressContentEditableWarning`, `suppressHydrationWarning`, `dangerouslySetInnerHTML` | React-only. Host writes `innerHTML` for the last. | Framework-only. |
| `autoFocus` | native `autofocus` on a `div` | A `div` is not focusable, so the attribute has no effect. | Native no-op (SG-13). |
| DOM event handlers (bubbling and `…Capture`) | every `on…` member of `HTMLAttributes` (about 150 with capture twins): `onFocus`, `onBlur`, `onChange`, `onInput`, `onClick`, `onKeyDown`, `onPointerEnter`, `onMouseEnter`, `onTouchStart`, `onScroll`, `onAnimationEnd`, `onToggle`, and so on | Host adds native listeners. The DOM name is the React name without `on`, lower-cased, with the exceptions in the next column. `onDoubleClick` → `dblclick`; `onFocus`/`onBlur` → `focusin`/`focusout` (bubbling, `relatedTarget`; SG-6); `…Capture` → `{capture: true}` | Native. The group dispatches none of these. |

React's `onChange` fires for `input` and `change` on form controls and does not map to one DOM name. A host that moves a React handler to native must choose the DOM event deliberately.

## Value channels and form contract

Not applicable. `GroupProps` has no `value`, `defaultValue`, `onChange`, `name`, `form`, or submission member. The group contributes nothing to `FormData`. Whether a child is submitted is decided by that child alone. Requirement GROUP-008 is recorded as **not applicable**, with this reason, and has no browser case. GROUP-003 covers the form consequence of disabled (case 13).

## DOM ownership and semantics

| Element or part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |
| Group root (`div` or `ui-group`) | `id`, `class`, `style`, `tabindex`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `aria-disabled`, `aria-invalid` (read only), every native attribute above, `role` when host-written, children | `role="group"` only when absent (`life.attr`); `data-ui-state` tokens `disabled`, `readonly`, `invalid` (`projectTokens`); `data-ui-focus-visible="true"` (`projectExtension`); `data-ui-root="group"` (lifetime marker, unless CI-1); `data-ui-ready` (element only, from the base) | Focus is the document's. Hover is the browser's `:hover`. Child disabled state belongs to each child. | Each owned attribute uses `life.attr`, restored on destroy only if its value still equals the controller's last write. Tokens leave through `projectTokens`. The controller writes no ARIA attribute, so nothing ARIA needs restoring. |
| Children | Everything | Nothing: the controller never writes a child attribute, property or style. | The child's own. | n/a |

**Roles and names.** The root carries `group`, `region` or `presentation`. A `region` needs a usable name. `presentation` is host-authored and removes the group's own semantics; children keep their roles (GROUP-001). The group has no live region and announces nothing.

**Keyboard and pointer.** The group handles no keyboard or pointer input. Tab order and pointer targets are the children's. It takes no pointer capture. Touch is not special-cased (OD-4).

**Style.** No inline style is written. The harness `styleOwnership` is `[]`.

## State machines

Group has one flat owner per attachment. The element lifecycle is the shared `UiElement` machine (`src/elements/base.ts`), used unchanged. Only its group-specific outcomes are listed.

### Owner `group` (controller)

**States.** `outside` (focus is not inside the group), `inside` (focus is inside), `stopped` (destroyed).

**Context.**

- `options`: the accepted explicit snapshot, `{disabled?, readOnly?, invalid?}`.
- `ariaDisabled`, `ariaInvalid`: booleans read from the host attributes (the source's fallback). Only the controller's observation writes these.
- `focusVisible`: boolean.

Effective values, computed by the projection and never stored: `isDisabled = options.disabled ?? ariaDisabled`, `isInvalid = options.invalid ?? ariaInvalid`, `isReadOnly = options.readOnly ?? false`.

**Events.**

- `OPTIONS {options}`: a complete snapshot from `attachGroup`'s `update` or the element's `.options`, attribute changes or `refresh`.
- `OBSERVE {within, ariaDisabled, ariaInvalid}`: sent by an effect that reads the DOM. Sent once at attach, on each observed mutation, and by `refresh()`. `within` is `root.contains(ownerDocument.activeElement)`.
- `FOCUS_IN {target, modality}`: a native `focusin` on the root.
- `FOCUS_OUT {toInside}`: a native `focusout` on the root. `toInside` is `root.contains(relatedTarget)`.
- `MODALITY {modality}`: from the modality subscription (with CI-3, the text-field-filtered view).
- `DESTROY`: from `destroy()` or from disconnection.

**Initial snapshot.** Built by `attachGroup` before the first commit, with `state = 'outside'`, `focusVisible = false`, and `ariaDisabled`/`ariaInvalid` read from the attributes. The initial focus state is **outside even when a child already has focus**, which is the source's behaviour (`useFocusRing` starts `isFocusVisibleState` as `isFocused && isFocusVisible`, and `isFocused` starts `false`; `useFocusWithin` changes state only on a focus event, lines 94 to 103). The native `:focus-within` is still correct, and the gap is recorded (case 10, and OD-11).

**Transition table**

| State | Event | Guard | Next | Context change | Effect or cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| outside, inside | OPTIONS | options valid | same | `options` replaced | commit projects | accepted |
| any | OPTIONS | options invalid | same | none | none (the caller throws `TypeError`, previous snapshot stays) | rejected |
| outside | FOCUS_IN | `target === activeElement` (`useFocusWithin.ts` line 94) | inside | `focusVisible = modality !== 'pointer'` | commit projects extension | accepted |
| outside | FOCUS_IN | `target !== activeElement` | same | none | none | ignored (not the focused element) |
| inside | FOCUS_IN | none | same | none | none | ignored (internal move) |
| inside | FOCUS_OUT | `toInside = true` | same | none | none | ignored (internal move, `useFocusWithin.ts` line 64) |
| inside | FOCUS_OUT | `toInside = false` | outside | `focusVisible = false` | commit projects | accepted |
| outside | FOCUS_OUT | none | same | none | none | ignored |
| inside | MODALITY | modality changed | same | `focusVisible = modality !== 'pointer'` | commit projects | accepted |
| inside | MODALITY | modality unchanged | same | none | none | ignored |
| outside | MODALITY | none | same | none | none | ignored |
| any | OBSERVE | `ariaDisabled` or `ariaInvalid` changed | same | those fields replaced | commit projects | accepted |
| inside | OBSERVE | `within = false` | outside | `focusVisible = false` | commit projects | accepted (the focused child was removed and no `focusout` came) |
| outside | OBSERVE | `within = true` | same | none | none | ignored (promotion happens only on a focus event, as in the source) |
| any | OBSERVE | nothing changed | same | none | none | ignored |
| any | DESTROY | none | stopped | none | `life.defer`: stop the owner, release the modality subscription and the observer and listeners, then `lifetime.destroy()` restores owned attributes and removes tokens | accepted |
| stopped | any | none | stopped | none | none | ignored (stopped). A late native callback is counted by the ledger as late. |

**Ordering and reentrancy.** Every event goes through the owner's queue. Commit writes owned attributes and tokens and never sends an event. The observer and modality callbacks each send one event and rely on the queue. No effect assigns state.

**Generations.** No asynchronous work starts, so no operation generation is needed. Late callbacks after `DESTROY` are dropped by `owner.alive` and by the scope.

**Failure.** Only attachment fails: non-boolean options throw `TypeError`; an unsupported role or an unnamed region throws `GroupStructureError` (a new error class local to the behaviour module); a disconnected root or a duplicate attachment throws from `lifetime`. `attachGroup` destroys the lifetime it created before rethrowing, so nothing leaks.

**Disconnect and reconnect.** Disconnection destroys the attachment. Reconnection starts a fresh attachment with the initial snapshot above. Nothing carries over, because the group has no uncontrolled value.

### Focus-visible rule (from the source)

| Source fact | Reference |
| --- | --- |
| `isFocusVisible()` returns `currentModality !== 'pointer'` | `useFocusVisible.ts` line 320 to 321 |
| Pointer and mouse-down events set the modality to `pointer` and notify | `handlePointerEvent`, lines 95 to 101 |
| Keyboard events set `keyboard` (for valid keys) | `handleKeyboardEvent`, lines 86 to 93 |
| A focus with no preceding input sets `virtual` | `handleFocusEvent`, line 142 |
| A keystroke in a text field does not notify the focus-visible listener, except for `Tab` and `Escape` | `isKeyboardFocusEvent`, lines 376 to 402; `FOCUS_VISIBLE_INPUT_KEYS` lines 59 to 62; `nonTextInputTypes` lines 360 to 370 |
| The focus-visible state updates only when a listener fires; it starts as `false` | `useFocusRing.ts` lines 44 to 49 and 60; `useFocusVisibleListener` lines 424 to 448 |

Expected Keel results:

| Situation | `data-ui-focus-visible` |
| --- | --- |
| Pointer press focuses a child | absent |
| Tab enters the group | present |
| Tab moves between children | unchanged |
| Pointer moves between children | absent |
| Typing in a text child after a pointer focus | absent (needs CI-3) |
| Typing in a text child after a Tab focus | unchanged (present) |
| Script focuses a child with no preceding input | present |
| Focus leaves the group | absent |

**Why a projection, not CSS alone.** Browsers commonly match `:focus-visible` on a focused text input whatever the input method was. If that holds in an engine, `:has(:focus-visible)` would show a ring after a pointer focus into a text child, which the source hides. Case 58 measures the native value in each engine instead of assuming it. The extension is needed only if that native result differs from the source.

**Modality source.** The rule reads K04 (`observeModality`). That service sets `keyboard` for every keydown, so it cannot express the text-field exception by itself (CI-3). A second inherited difference: after a pointer press, a later script focus keeps `pointer` in the service, where the source resets to `virtual` (`handleFocusEvent`, line 142). That is an existing K04 behaviour and is recorded, not changed here.

### Element lifecycle (group outcomes only)

| Event | Condition | Outcome |
| --- | --- | --- |
| CONNECT | role is not `region`, or `region` has a usable name | `partsComplete()` true; controller attaches; `data-ui-ready="true"` |
| CONNECT | `region` without a usable name | `partsComplete()` false; state `waiting`; `data-ui-ready="false"`; no tokens; no controller (OD-7) |
| CONNECT | unsupported role value | attachment throws `GroupStructureError`; state `failed`; `reportError`; `data-ui-ready="false"`; retried on the next mutation or attribute change (base rule) |
| ATTRIBUTE `disabled`, `readonly`, `invalid` | any | `update` with the composed snapshot |
| MUTATED on `aria-disabled`, `aria-invalid`, `aria-label`, `aria-labelledby`, `role` | any | probe; a lost name goes to `waiting`; otherwise `refresh` |
| DISCONNECT | any | release; controller destroyed |

`observedSubtreeAttributes` is `['role', 'aria-disabled', 'aria-invalid', 'aria-label', 'aria-labelledby']`. The controller's own writes are discarded by the base's `takeRecords` after each effect, so the default `role` write does not loop.

**Direct attachment observers.** Direct attachment cannot rely on the element's observer. It owns one `MutationObserver` on the root (child list plus the attributes `aria-disabled`, `aria-invalid`, `aria-label`, `aria-labelledby`). Each callback reads the DOM and sends `OBSERVE`, counted as one observer. A change to `role` is seen by `refresh()` only. This is documented, not hidden.

## Public projections

| Subject | Projection | Meaning | Source of truth | Native or semantic counterpart |
| --- | --- | --- | --- | --- |
| Group root | `data-ui-state` token `disabled` | The group is disabled. Children are not affected. | `options.disabled`, else host `aria-disabled` | Source parity: no ARIA write. The source writes `data-disabled` (line 132). |
| Group root | `data-ui-state` token `readonly` | The group is read-only. | `options.readOnly` | Source writes `data-readonly` (line 134); no ARIA. |
| Group root | `data-ui-state` token `invalid` | The group as a whole is invalid. | `options.invalid`, else host `aria-invalid` | Source writes `data-invalid` (line 133); no ARIA. |
| Group root | `data-ui-focus-visible="true"` (extension, owner shared modality) | Focus is inside the group and the focus-visible rule holds | Focus state and modality | Native `:focus-visible` on the focused child is a different rule. |
| Group root | native `:focus-within` (not a projection) | Focus is inside | Browser | `focusin`/`focusout` with `relatedTarget`. |
| Group root | native `:hover` (not a projection) | Pointer is over the group or a descendant | Browser | `pointerenter`/`pointerleave`. |
| Group root | `data-ui-ready` (element only) | Attachment complete | Base lifecycle | none |
| Group root | `data-ui-activity`, `data-ui-result` | **Not written.** The group has no operation. | n/a | n/a |
| Group root | `data-ui-root="group"` (direct and element forms) | Instance boundary of this attachment | `lifetime` | none; removable for composers by CI-1 |

No `hovered`, `focus-within` or `focused` token is added. `STATE_TOKENS` in `src/internal/state.ts` has no such token, and the CSS pseudo-classes express both facts.

**Compatibility aliases.** None. `src/styles` has no selector for `data-disabled`, `data-invalid`, `data-readonly`, `data-hovered`, `data-focus-within` or `data-focus-visible` on a group. The only group-related class is the host's `.ui-button-group` (`src/styles/controls.css` line 158), which is layout only.

## Style ownership

None. No inline style is written. `styleOwnership: []`.

## Acceptance matrix

Each row is one test case. The title begins with the requirement ID, as the conventions require. Browser projects are `chromium`, `firefox` and `webkit` unless the row says otherwise. Engine-specific expectations are asserted per engine, and the comment in the case names the difference.

**Count.** 69 cases. Rows 27 and 28 run in two projects (`chromium`, `webkit`), because the Firefox touch evidence gap is named in OD-10. The other 67 run in three. That is 67 × 3 + 2 × 2 = **205 test runs**. Rows 16 to 23 are the eight generated combinations of the three tokens and are counted individually.

| # | Requirement | Source or rationale | Variant, state or transition | Setup and input | Observable result | Projects | Case title |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | GROUP-001 | `Group.test.tsx` "default class"; `Group.tsx` line 127 | element with no `role` | `<ui-group aria-label="Controls">` | `role="group"` written; `getByRole('group', {name: 'Controls'})` finds it | 3 | `GROUP-001 an enhanced group without a role attribute is exposed as group` |
| 2 | GROUP-001 | source `role` prop `region` | region named by `aria-label` | `<ui-group role="region" aria-label="Filters">` | `getByRole('region', {name: 'Filters'})` | 3 | `GROUP-001 region named by aria-label is exposed as a named region` |
| 3 | GROUP-001 | region naming | region named by `aria-labelledby` | heading with `id`; group with `aria-labelledby` | region named by heading text | 3 | `GROUP-001 region named by aria-labelledby takes the heading text` |
| 4 | GROUP-001 | `presentation` role | presentation root with a button | `<ui-group role="presentation">` | no group or region role; button keeps role `button` | 3 | `GROUP-001 presentation role writes no group semantics and keeps child roles` |
| 5 | GROUP-001 | brief: children keep roles | nested roles | textbox, radio group, button inside | each child keeps its role and name | 3 | `GROUP-001 descendants keep their own roles and names` |
| 6 | GROUP-001 | region rule | region without a name | `<ui-group role="region">` | `data-ui-ready="false"`; no `data-ui-state`; no `data-ui-root`; adding `aria-label` readies it | 3 | `GROUP-001 region without a name stays unready until it is named` |
| 7 | GROUP-001 | region rule after ready | ready region, name removed | remove `aria-label` | element unready; tokens removed | 3 | `GROUP-001 removing a region's name returns it to unready` |
| 8 | GROUP-002 | SD-9 policy; `useFocusWithin.ts` lines 64, 94 | entry, internal move, exit | Tab in, Tab to button, Tab out; host listens for `focusin`/`focusout` | exactly one entry and one exit from outside; internal events carry `relatedTarget` inside | 3 | `GROUP-002 focusin and focusout show only the entry and exit of the group` |
| 9 | GROUP-002 | `:focus-within` | internal movement | as row 8 | `:focus-within` matches after each Tab and clears only on exit | 3 | `GROUP-002 focus-within holds through internal movement and clears on exit` |
| 10 | GROUP-002 | source start state (`useFocusRing.ts` 47 to 49) | child focused before attach | focus input, then attach | `:focus-within` true (native); `data-ui-focus-visible` absent (source gap, OD-11) | 3 | `GROUP-002 a child focused before attach gives native focus-within but no projection` |
| 11 | GROUP-002 | pointer then keyboard | press input, Tab to button | pointer press on input, then Tab | `:focus-within` holds through the Tab; WebKit does not focus a button on press (D-017), so the case asserts the focused element before the Tab per engine | 3 | `GROUP-002 focus-within holds after a pointer press on a child` |
| 12 | GROUP-003 | `isDisabled`; line 132 | disabled | `<ui-group disabled>` with input and button | token `disabled`; input typeable; button clickable; `input.disabled` false | 3 | `GROUP-003 disabled group projects its token and leaves children enabled` |
| 13 | GROUP-003 | brief: fieldset comparison | disabled group vs disabled fieldset | `<form>` with `<fieldset disabled>` and `<ui-group disabled>`, each holding a named input | fieldset child disabled and absent from `FormData`; group child enabled and present | 3 | `GROUP-003 a disabled group keeps child values in FormData, unlike a disabled fieldset` |
| 14 | GROUP-003 | `isReadOnly`; line 134 | read-only | `<ui-group readonly>` with input | token `readonly` only; no `aria-readonly` on the group; input editable | 3 | `GROUP-003 read-only projects its token and writes no ARIA on the group` |
| 15 | GROUP-003 | `isInvalid`; line 133 | invalid | `<ui-group invalid>` with input | token `invalid`; no `aria-invalid` written; input validity unchanged | 3 | `GROUP-003 invalid projects its token and writes no ARIA` |
| 16 | GROUP-003 | variant matrix | disabled 0, readonly 0, invalid 0 | generated | no token | 3 | `GROUP-003 disabled=false readonly=false invalid=false projects no tokens` |
| 17 | GROUP-003 | variant matrix | disabled 1 only | generated | `disabled` only | 3 | `GROUP-003 disabled=true readonly=false invalid=false projects disabled only` |
| 18 | GROUP-003 | variant matrix | readonly 1 only | generated | `readonly` only | 3 | `GROUP-003 disabled=false readonly=true invalid=false projects readonly only` |
| 19 | GROUP-003 | variant matrix | invalid 1 only | generated | `invalid` only | 3 | `GROUP-003 disabled=false readonly=false invalid=true projects invalid only` |
| 20 | GROUP-003 | variant matrix | disabled and readonly | generated | `disabled readonly` in canonical order | 3 | `GROUP-003 disabled=true readonly=true invalid=false projects disabled and readonly` |
| 21 | GROUP-003 | variant matrix | disabled and invalid | generated | `disabled invalid` | 3 | `GROUP-003 disabled=true readonly=false invalid=true projects disabled and invalid` |
| 22 | GROUP-003 | variant matrix | readonly and invalid | generated | `readonly invalid` | 3 | `GROUP-003 disabled=false readonly=true invalid=true projects readonly and invalid` |
| 23 | GROUP-003 | variant matrix | all three | generated | `disabled readonly invalid` | 3 | `GROUP-003 disabled=true readonly=true invalid=true projects all three` |
| 24 | GROUP-004 | `onHoverStart`/`onHoverEnd`; `useHover.ts` line 191 | nested children | move pointer child to child, then out | `:hover` on the group while over any child; cleared on leaving the whole group | 3 | `GROUP-004 :hover covers the group across nested children and clears on leave` |
| 25 | GROUP-004 | native enter and leave | counting | move in and out once | host `pointerenter` and `pointerleave` fire once each on the group | 3 | `GROUP-004 pointerenter and pointerleave fire once on the group` |
| 26 | GROUP-004 | `useHover.ts` line 237 (disabled ends hover) | disabled while hovered | hover, then `.options = {disabled: true}` | `:hover` stays true (native, recorded difference); token present; CSS gate `:hover:not([data-ui-state~="disabled"])` does not match | 3 | `GROUP-004 a disabled group keeps native :hover (recorded difference)` |
| 27 | GROUP-004 | touch synthesis (`useHover.ts` line 115 ignores touch) | tap on a child | `tap` in a touch-enabled project | zero `ui-*` events; no token | chromium, webkit | `GROUP-004 a touch tap dispatches nothing and projects nothing` |
| 28 | GROUP-004 | engine fact (criterion 5) | `:hover` after the same tap | as row 27 | asserted equal to the per-engine value recorded in the contract before freeze (to be measured; not yet recorded) | chromium, webkit | `GROUP-004 :hover after a touch tap matches the recorded engine value` |
| 29 | GROUP-005 | removal of focused child | focused input removed | focus input, remove it | `data-ui-focus-visible` and `:focus-within` cleared without a `focusout` | 3 | `GROUP-005 removing the focused child clears focus state without a focusout` |
| 30 | GROUP-005 | pending observation | replacement in the same task | focus input, mutate, replace fixture in one task | the new group has no stale flag; the old group's observer and listeners do not run | 3 | `GROUP-005 replacing the group during a pending observation leaves no stale focus` |
| 31 | GROUP-005 | listener release | host focus listeners on the replaced group | count after replacement | count does not increase | 3 | `GROUP-005 a replaced group's listeners never fire after removal` |
| 32 | GROUP-006 | brief: innerHTML initialisation | plain markup | fixture markup only | names, relations and tokens correct; harness boundary passes | 3 | `GROUP-006 markup initialised by innerHTML is named and projected without a stylesheet` |
| 33 | GROUP-006 | property before upgrade (base rule) | `.options` before connection | reserved tag, subclass probe | `disabled` option recovered; token present | 3 | `GROUP-006 options assigned before upgrade are recovered` |
| 34 | GROUP-006 | attributes at connection | `disabled readonly invalid` | `<ui-group disabled readonly invalid>` | three tokens in canonical order | 3 | `GROUP-006 attributes present at connection project on the first attachment` |
| 35 | GROUP-006 | invalid structure | unsupported role | `<ui-group role="button">` | unready; `GroupStructureError` reported; `consumeBrowserErrors(/GroupStructureError/)` returns it | 3 | `GROUP-006 an unsupported role value is unready and reports the error` |
| 36 | GROUP-007 | complete snapshot (`update`) | omitted `disabled` | `disabled: true`, then `update({})` | `disabled` token removed; host `aria-disabled` (if any) now the only source | 3 | `GROUP-007 a complete snapshot reverts an omitted disabled to its fallback` |
| 37 | GROUP-007 | attribute after `.options` (base rule) | precedence | set `.options.disabled = false`, then add attribute `disabled` | attribute overrides; removing it restores the option | 3 | `GROUP-007 an attribute change after .options overrides its field` |
| 38 | GROUP-007 | refresh | host changed name and role | change `aria-label` and `role`, call `refresh()` | no stale tokens or focus flag; name read correctly | 3 | `GROUP-007 refresh reconciles a changed name without stale state` |
| 39 | GROUP-007 | no request, no event | options update and refresh during focus | count `ui-*` events | zero | 3 | `GROUP-007 options updates and refresh dispatch no DOM event` |
| 40 | GROUP-009 | disconnect while focused, reconnect | focus input, detach, reattach the same element | focus state recomputed from the initial snapshot (outside, per source) | 3 | `GROUP-009 reconnecting starts from a fresh attachment` |
| 41 | GROUP-009 | pending reconcile after detach | mutation, then detach in one task | no projection onto the detached element; no observer callback | 3 | `GROUP-009 a pending reconcile after detach projects nothing` |
| 42 | GROUP-010 | independence | two sibling groups, focus in one | only that one has the extension; tokens independent | 3 | `GROUP-010 two sibling groups keep independent tokens and focus` |
| 43 | GROUP-010 | nested composition | outer contains inner; focus inner; disable inner | outer `:focus-within` holds; outer not disabled | 3 | `GROUP-010 outer focus-within holds inside a nested group and disabling the inner leaves the outer` |
| 44 | GROUP-010 | destroy restoration | host writes after attach, then destroy | owned tokens and extension removed; host writes survive | 3 | `GROUP-010 destroy removes only controller-owned writes` |
| 45 | GROUP-010 | composition with plain part | plain `div[data-ui-part=group]` in an outer root | outer `owned()` finds its descendant part | 3 | `GROUP-010 a plain group part does not hide its descendants from the outer root` |
| 46 | GROUP-010 | composition with `ui-group` | `<ui-group>` wrapping a part in an outer root | outer `owned()` excludes it (documented boundary) | 3 | `GROUP-010 a ui-group boundary hides its parts from the outer root` |
| 47 | GROUP-011 | repeated run | lifecycle scenario run twice on one page | baseline assertions hold after each replacement | 3 | `GROUP-011 the lifecycle scenario repeated on one page returns to baseline` |
| 48 | GROUP-011 | alternative order | scenarios B then A | no residue from either | 3 | `GROUP-011 the scenarios in reversed order leave no residue` |
| 49 | GROUP-101 | role default (`Group.tsx` 127) | role absent vs host `region` | written `group` removed on destroy; host region kept | 3 | `GROUP-101 the default role is written only when absent and restored on destroy` |
| 50 | GROUP-101 | role validity | direct attachment, `role="button"` | throws `GroupStructureError`; lifetime released | 3 | `GROUP-101 direct attachment rejects an unsupported role` |
| 51 | GROUP-102 | region naming | `aria-labelledby` to a missing id | direct throws; element unready | 3 | `GROUP-102 aria-labelledby to a missing id is not a usable name` |
| 52 | GROUP-102 | region naming | `aria-labelledby` to whitespace-only text | not named; unready | 3 | `GROUP-102 aria-labelledby to empty text is not a usable name` |
| 53 | GROUP-103 | `useFocusVisible.ts` 320 to 321, 95 to 101 | pointer focus on a text input | pointer press | extension absent | 3 | `GROUP-103 a pointer focus does not project focus-visible` |
| 54 | GROUP-103 | keyboard entry | Tab into group | Tab | extension present | 3 | `GROUP-103 a Tab entry projects focus-visible` |
| 55 | GROUP-103 | virtual focus (`useFocusVisible.ts` 142) | Tab in and out, script focus back | script `focus()` | extension present | 3 | `GROUP-103 a script focus after keyboard interaction projects focus-visible` |
| 56 | GROUP-103 | text-field exception (`useFocusVisible.ts` 376 to 402) | pointer focus, then type a letter | pointer press, `keyboard.type('a')` | extension absent. **Blocked on CI-3**; not skipped | 3 | `GROUP-103 typing in a text child after a pointer focus does not project focus-visible` |
| 57 | GROUP-103 | text-field exception, keyboard route | Tab into text child, then type | Tab, then type | extension remains present | 3 | `GROUP-103 typing after a Tab entry keeps focus-visible` |
| 58 | GROUP-103 | engine fact (criterion 5) | native `:has(:focus-visible)` after the pointer focus of row 53 | read the native selector | asserted equal to the per-engine value recorded in the contract before freeze (to be measured) | 3 | `GROUP-103 native :has(:focus-visible) after a pointer text focus matches the recorded engine value` |
| 59 | GROUP-104 | projection policy | full interaction sequence, `ui-*` event log | count events; read tokens | zero `ui-*` events; no `hovered` or `focus-within` token | 3 | `GROUP-104 the group dispatches no ui-* event and projects no hover or focus-within token` |
| 60 | GROUP-105 | source fallback `Group.tsx` 108 | host `aria-disabled="true"`, no option | attach | token `disabled` present | 3 | `GROUP-105 host aria-disabled true disables the group when no option is given` |
| 61 | GROUP-105 | source fallback `Group.tsx` 109 | host `aria-invalid="true"`, no option | attach | token `invalid` present | 3 | `GROUP-105 host aria-invalid true makes the group invalid when no option is given` |
| 62 | GROUP-105 | option precedence | `disabled: false` with host `aria-disabled="true"` | attach | not disabled (explicit option wins) | 3 | `GROUP-105 an explicit disabled false overrides host aria-disabled` |
| 63 | GROUP-105 | source `!== 'false'` | host `aria-disabled="false"` | attach | not disabled | 3 | `GROUP-105 host aria-disabled false does not disable the group` |
| 64 | GROUP-106 | appearance boundary | attach and interact | inspect style and class | no inline style; no `react-aria-Group` class; `styleOwnership` empty | 3 | `GROUP-106 the group writes no style and no default class` |
| 65 | GROUP-107 | invalid option type | `attachGroup(el, {disabled: 'yes'})` | call | throws `TypeError`; no lifetime left | 3 | `GROUP-107 a non-boolean option throws before any attachment` |
| 66 | GROUP-107 | duplicate attachment | `attachGroup` twice on one root | second call | second throws from `lifetime`; first intact | 3 | `GROUP-107 a duplicate attachment throws and leaves the first intact` |
| 67 | GROUP-107 | disconnected root | element not in the document | `attachGroup` | throws; nothing projected | 3 | `GROUP-107 a disconnected root throws` |
| 68 | GROUP-107 | direct region rule | `role="region"`, no name | `attachGroup` | throws `GroupStructureError` | 3 | `GROUP-107 direct attachment rejects an unnamed region` |
| 69 | GROUP-107 | update failure | `update({invalid: 1})` | call | throws `TypeError`; previous snapshot still in force | 3 | `GROUP-107 an invalid update keeps the previous snapshot` |

**Coverage boundaries (honest).** Engine behaviour for focus-visible and `:hover` can differ, so rows 11, 26, 28, 58 and the focus assertions measure each engine. Touch needs a touch-enabled project (OD-10). Screen-reader output is not tested; roles and names are asserted through the DOM and role locators only. Row 56 cannot pass until CI-3 exists, and row 58's expected values are filled in from a measurement run before freezing. Neither is skipped.

## Assignment boundary

- **Allowed paths** (from `assignments-group.json`): `src/behaviours/group/`, `src/elements/group.ts`, `tests/browser/group.spec.js`, `docs/components/group.md`, this contract, `docs/implementation/reports/group.json`.
- **Forbidden shared paths**: `package.json`, `package-lock.json`, `src/internal/`, `src/elements/base.ts`, `tests/browser/support/`, `vite.browser.config.ts`, `playwright.config.js`, `biome.json`, `src/index.ts`, and implementation docs other than this contract and the report.
- **Spec file.** `tests/browser/group.spec.js`, plain JavaScript. It uses `componentFile` from `tests/browser/support/component-file.js` with `entry: '/build/elements/group.js'`, `tags: ['ui-group']`, `styleOwnership: []` and `verifyReleased: expectReleased` from `tests/browser/support/diagnostics.js`. Direct-attachment cases import `/build/behaviours/group.js` in the same file.
- **Port and output:** `43223`, `test-results/group`.
- **Commands** (conventions §10):

  ```sh
  cd <worktree>/packages/design-system
  npm run build:browser
  KEEL_TEST_PORT=43223 KEEL_TEST_OUTPUT=test-results/group npx playwright test -c playwright.config.js tests/browser/group.spec.js --workers=1 --project=chromium
  KEEL_TEST_PORT=43223 KEEL_TEST_OUTPUT=test-results/group npx playwright test -c playwright.config.js tests/browser/group.spec.js --workers=1
  npx tsc -p tsconfig.json --noEmit
  npx biome check --error-on-warnings --no-errors-on-unmatched src/behaviours/group src/elements/group.ts tests/browser/group.spec.js
  ```

- **Projects:** `chromium`, `firefox`, `webkit`, one worker (D-048). Touch needs OD-10. Rows blocked on CI-3 stay unresolved, not skipped.

## Source differences and proposals

### Source differences (SG-n)

Each row says whether the source is followed. Where Keel must differ, the reason is a native platform fact, a settled Keel policy (cited), or a brief requirement (cited).

| ID | Source | Keel | Why | Rows | Status |
| --- | --- | --- | --- | --- | --- |
| SG-1 | No propagation to descendants (no child receives the group flags in `Group.tsx`) | Same | Source parity | 12, 13 | Followed |
| SG-2 | `aria-disabled` and `aria-invalid` are read as fallbacks (`Group.tsx` 108, 109) | Same | Source parity | 60 to 63 | Followed |
| SG-3 | The source writes no `aria-disabled` or `aria-invalid` on the group | Same (no write) | Source parity. A write is proposed as OD-6, not made by default. | 14, 15 | Followed |
| SG-4 | `isReadOnly` has no ARIA; source writes `data-readonly` only (line 134) | Token `readonly`, no ARIA | Source parity, token form | 14 | Followed, token form (SG-12) |
| SG-5 | Hover uses `useHover`: touch never starts hover (`useHover.ts` 115), disabled blocks it (114, 200, 218, 237), and callbacks fire | Native `:hover` and `pointerenter`/`pointerleave`. Touch and disabled are not gated. | Keel has no JavaScript hover owner, and the kit has no normalisation policy (OD-4). Settled policy: native events and pseudo-classes, no aggregate event (checkbox-group SD-9; radio-group RG-06 rejected). | 24 to 28 | Difference; OD-4 |
| SG-6 | `useFocusWithin` boundary callbacks (`useFocusWithin.ts` 64, 94 to 103) | Native `focusin`/`focusout` with `relatedTarget`, and `:focus-within` | Settled policy (SD-9, A-2) | 8, 9 | Difference, settled |
| SG-7 | Focus-visible within from the global modality and the text-field exception (`useFocusVisible.ts` 376 to 402) | Extension `data-ui-focus-visible`, with the exception supplied by CI-3 | A native `:has(:focus-visible)` may differ for text inputs (case 58 measures it) | 53 to 58 | Followed if CI-3 is approved |
| SG-8 | Initial focus-within state is `false` even with a focused child (`useFocusRing.ts` 47 to 49) | Same | Source parity. The native `:focus-within` is still correct. | 10 | Followed; gap recorded (OD-11) |
| SG-9 | No name required for `region` | Name required (waits or throws) | The brief requires a usable name; the source does not enforce it | 6, 7, 51, 52, 68 | Brief requirement (OD-7) |
| SG-10 | `role` is always written from the prop (`Group.tsx` 127) | `role` is a native attribute; the controller writes `group` only when absent | Keel form of the same default, with one authority (checkbox-group CG-11) | 1, 49 | Translation (OD-8) |
| SG-11 | Default class `react-aria-Group`; style and render functions | None | Appearance and framework exclusions (audit and shared rules §1) | 64 | Excluded |
| SG-12 | `data-disabled`, `data-invalid`, `data-readonly`, `data-hovered`, `data-focus-within`, `data-focus-visible` | Tokens `disabled`, `readonly`, `invalid`; the extension; `:hover` and `:focus-within` left to CSS | Keel public-state policy (conventions §7; shared rules §10) | 12, 14, 15, 53 | Keel policy |
| SG-13 | `autoFocus` on a non-focusable `div` | Native, no effect | Platform | none | Native no-op |
| SG-14 | `GroupContext`, `slot`, `render`, `ref` | Not implemented | Framework integration | none | Framework-only |

### Orchestrator decisions (OD-n)

| ID | Decision | Worker recommendation and reason | If rejected |
| --- | --- | --- | --- |
| OD-1 | Does `ui-group` exist, given it is an instance boundary? | **Keep it.** Standalone use and GROUP-006 need it, and the brief names the tag. Composers use the plain form. | Form C only; rows 33 to 35 move to direct attachment. |
| OD-2 | Approve CI-1 (boundary-free lifetime). | **Optional.** Route 1 in the composition contract works without it. Approve only if composers should reuse this controller. | Composers use Route 1. |
| OD-3 | Approve CI-3 (text-field exception in K04). | **Approve.** The source rule (`useFocusVisible.ts` 376 to 402) cannot be expressed without it. Rows 56 and 57 depend on it. | Drop the extension, record SG-7 as a difference, and remove rows 56 and 57. |
| OD-4 | A normalisation policy for hover and touch. GROUP-004 cites "the shared normalisation policy", but I searched `docs/component-kit` and the implementation folder and found no such policy. | **Proposed:** no JavaScript hover normalisation; `:hover` and native pointer events are the observations; touch is not special-cased; engine results are recorded per engine. | A JavaScript hover owner would be needed to exclude touch, which cuts across SD-9. |
| OD-5 | Naming. The brief says the focus-visible projection is a `data-ui-state` token. `STATE_EXTENSIONS` in `src/internal/state.ts` already registers `data-ui-focus-visible` as a separate extension, and D-015 says extensions are never tokens. | **Use the registered extension.** Nothing new is registered. | A token would need a new vocabulary entry. |
| OD-6 | Write `aria-disabled` and `aria-invalid` on the group, as checkbox-group does (CG-09, CG-10). | **Proposed, not default.** The source does not write them, so following it is correct. If approved, the writes must use `life.attr` and the reference rules of D-068 do not apply (no lists). I have not checked the ARIA 1.2 role definitions against this text; the orchestrator should. | No ARIA on the group; assistive technology is not told. |
| OD-7 | Region name: the element waits silently, direct attachment throws. | **Wait for the element**, because a name is an attribute a host may add after insertion. Direct attachment throws, as the base rule requires. | If an error is reported, rows 6 and 51 to 52 switch to `consumeBrowserErrors`. |
| OD-8 | `role` is a native attribute, not an option. | **Approve**, following checkbox-group CG-11. | An option would need its own attribute mapping. |
| OD-9 | No group event (`ui-focus-change`, `ui-hover-change`). | **No event.** Consistent with checkbox-group SD-9 and radio-group RG-06 (rejected). The existing registry in `src/internal/events.ts` has no fitting name. | A new registered name would be needed. |
| OD-10 | Touch evidence needs a touch-enabled project. | **Add one** for chromium and webkit through the orchestrator. Until then row 27 and 28 are an evidence gap for touch, not a pass. | Touch stays unverified. |
| OD-11 | The source's late focus start state (SG-8). | **Keep the source behaviour**, and propose observing the initial native focus as a Keel improvement, to be approved separately. | Accept the proposal and rows 10 and 40 change. |

### Proposed shared changes (CI-n)

Each proposal says why the existing module does not fit. These change orchestrator-owned files, so none is made here.

**CI-1. Boundary-free lifetime (`src/internal/controller.ts`).** Why not existing: `lifetime(root, kind)` always writes `data-ui-root`, which makes the root a boundary. A composer's group part must not be one, and `isInstanceRoot` depends on that attribute. Why only optional: Route 1 covers composers without any change. Proposed interface:

```ts
export function lifetime(
  root: HTMLElement,
  kind: string,
  options?: { readonly boundary?: boolean }, // default true
): LifetimeControls;
```

With `boundary: false` no `data-ui-root` is written. The connected-root and duplicate checks are unchanged. Default behaviour is unchanged.

**CI-3. Text-field exception in the modality service (`src/internal/modality.ts`).** Why not existing: `observeModality` reports every keydown as `keyboard` (its `keydown` handler, `start()`), while the source suppresses focus-visible changes for keystrokes in text fields except `Tab` and `Escape` (`useFocusVisible.ts` 376 to 402). Changing the global value would alter every composite, so the exception must be opt-in. Proposed interface:

```ts
export function observeModality(
  scope: Scope,
  doc: Document,
  listener?: (modality: Modality) => void,
  options?: { readonly textFieldKeys?: boolean }, // default false
): () => Modality;
```

When `textFieldKeys` is true, the returned getter and this subscriber's listener ignore a keydown whose target is a text field (the source's definition: an `input` whose type is not in `nonTextInputTypes`, a `textarea`, or contenteditable) and whose key is neither `Tab` nor `Escape`. Other subscribers are unaffected.

**Inherited difference (not raised as a change).** The K04 service keeps `pointer` after a later script focus; the source resets to `virtual` (`handleFocusEvent`, line 142). Recorded here because the group inherits it.

**Reuse check.** Nothing new is proposed for events (none), tokens (`disabled`, `readonly`, `invalid` exist in `STATE_TOKENS`), extensions (`data-ui-focus-visible` exists), or ARIA reference lists (none written). `GroupStructureError` is a class local to `src/behaviours/group/index.ts`, not a shared service.

**Closest integrated family.** `checkbox-group` is integrated. Its group-level decisions are followed where the source agrees (native focus events, SD-9; the token vocabulary). They are not copied where the source differs: checkbox-group writes `aria-disabled` only because `useCheckboxGroup` does, and Group's source does not, so this contract does not write it by default (OD-6).

## Phase A status

Freezing needs decisions in this order: OD-3 and CI-3 (rows 56 and 57 depend on them), OD-4 (touch), OD-6 (ARIA), OD-7 and OD-8 (region and role shape), OD-1 and OD-2 (element and composition), and OD-10 (touch project). Rows 28 and 58 need a measurement run in all three engines before their expected values can be recorded. No implementation or test code has been written.

## Orchestrator freeze (revision 1)

Frozen by the orchestrator on 2026-11-30 against integration commit f7b1c29, after reading the pinned `react-aria-components/src/Group.tsx` (lines 100 to 125). These amendments override anything above that conflicts with them.

- **A-1.** OD-1 (keep `ui-group`), OD-5 (focus-visible within is the registered `data-ui-focus-visible` extension, D-015), OD-7 (a `region` without a usable name: the element waits, direct attachment throws), OD-8 (`role` is a native host attribute), OD-9 (no group event) and OD-11 (the source's initial focus-within state, kept for parity) are approved.
- **A-2 (OD-6 rejected, source parity).** The source writes no ARIA on the group: it reads a host's `aria-disabled` and `aria-invalid` as fallbacks for `isDisabled` and `isInvalid` (lines 108 and 109) and projects only render state. Keel does the same: read the host attributes as fallbacks, project tokens, write no ARIA, and add no option for it.
- **A-3 (OD-2 rejected).** No boundary-free lifetime (CI-1). Composers project their conditions with `projectTokens` on their own lifetime, which the shared state rules already merge per element (D-056).
- **A-4 (OD-3 accepted, additive).** CI-3 is approved as proposed: `observeModality(scope, doc, listener?, { textFieldKeys?: boolean })`, default off, so the six current users (tooltip, listbox, dialog, popover, menu, grid-list) are unchanged. With `textFieldKeys: true`, keys typed into a text field do not switch the modality to keyboard, as the source's `useFocusVisible` rule does (cite the lines). Implement it as your first, separate commit, with a FOUNDATION case for both settings; the foundation spec and the listbox spec must pass unmodified. `src/internal/modality.ts` and `tests/browser/foundation.spec.js` are in your allowed paths for that commit only.
- **A-5 (OD-4).** Accepted: hover is native `:hover` with no JavaScript normalisation; SG-5 records that `:hover` cannot be gated on disabled or touch. No shared normalisation policy exists in the kit; the brief's reference is read as this.
- **A-6 (OD-10).** No new Playwright project. Touch rows use an emulated-touch browser context (`hasTouch`) created inside the spec, as combobox does, and labelled in their titles; Firefox touch stays an evidence gap.
- **A-7 (rows 28, 56, 58).** Measure the engine facts in Phase B and write the expected values from the measurement in all three engines (lesson 6); row 56 is unblocked by A-4.
- **A-8.** SG-1 to SG-14 are recorded compatibility differences. 69 rows, each with a case whose title starts with its requirement ID. Run engines one at a time with one worker (D-048) on port 43223.
- **A-9.** Before implementing: delete your untracked draft, merge `components/implementation` into `comp/group`, and confirm the frozen hash.

## Orchestrator correction (revision 2)

Recorded at integration of `fae98af` (modality option `1055f59`, FOUNDATION-049 and 050).

- **A-R2-1.** The Tab-sequence rows (8 to 11) use text inputs instead of buttons in their fixtures, because WebKit on macOS keeps buttons out of the Tab order (D-043); the assertions are unchanged.
- **A-R2-2 (measured engine facts).** `:hover` after a touch tap is true in Chromium and WebKit (Firefox: no touch emulation, evidence gap). Native `:has(:focus-visible)` after a pointer focus on a text input is true in all three engines, so the CSS path would show a ring the source hides; the `data-ui-focus-visible` projection stays. Typing after a pointer focus does not switch focus-visible with `textFieldKeys` (row 56).
- **A-R2-3 (watch).** LISTBOX-114 failed twice in about eight foundation and listbox runs during this work (once each in Chromium and Firefox), not reproduced since or at the base commit. Watched in the next full run.
