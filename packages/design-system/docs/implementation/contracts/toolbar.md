# Toolbar contract (`toolbar`, attempt toolbar-1)

Source: react-aria at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Brief: `docs/component-kit/components/toolbar.md`.
Closest integrated families: `group` (role, naming and the controller shape) and `toggle-button-group` (its arrow-key and RTL handling, and its nested-in-toolbar rule). Dependencies: none.

Line references below are to the pinned files: `useToolbar.ts` (react-aria/src/toolbar), `Toolbar.tsx` (react-aria-components/src), `FocusScope.tsx`, `isFocusable.ts`, `isElementVisible.ts`, `scrollIntoView.ts`, `I18nProvider.tsx` (packages/react-aria/src/i18n). The other files are under packages/react-aria/src/ and packages/react-aria-components/src/.

## 1. Identity

- Tag: `ui-toolbar`. Owned part: `Toolbar` (the root). Behaviour: `attachToolbar(root, options)` in `src/behaviours/toolbar/index.ts`. Element: `src/elements/toolbar.ts`.
- Capabilities used: K04 modality (`observeModality`, for keyboard-only restore), K05 navigation (`directionOf`), K29 state (`projectExtension` for `data-ui-orientation`). Keel's `moveForKey` was not used: it maps Home and End, which the source does not handle, and its direction rule differs (section 3, D-4). K06 text-field policy is implemented locally (D-2), because `isEditingShortcut` covers shortcuts, not arrow keys.
- No new registered event, state token, or extension. `data-ui-orientation` already exists (D-015).

## 2. Anatomy

```html
<ui-toolbar aria-label="Text formatting" orientation="vertical">
  <button type="button">Bold</button>
  <button type="button">Italic</button>
</ui-toolbar>
```

Plain HTML works without the element: `<div role="toolbar" aria-label="...">`. Plain-JavaScript initialisation: `import '/build/elements/toolbar.js'`, or `attachToolbar(div, {orientation})` from `/build/behaviours/toolbar.js`.

## 3. Decisions

- **D-1 Arrow keys walk the DOM, not a roving tab index.** The source's keydown handler (`useToolbar.ts` 72-122) calls `focusNext` and `focusPrevious` from the focus manager (`FocusScope.tsx` 960-1010), which walk every focusable descendant in document order (`getFocusableTreeWalker`, `FocusScope.tsx` 893-944). No `tabindex` is written anywhere in the source, so this controller writes none. Keel's walker is a `TreeWalker` with the source's acceptance test (`isFocusable.ts` 17-46: the native selector with `:not([hidden])`, `[tabindex]:not([disabled]):not([hidden])`, not inert, and visible by `checkVisibility`). Descendants of skipped elements are visited, as in the source.
- **D-2 Text fields keep their editing keys (brief line 49 and TOOLBAR-005; differs from source).** The source intercepts every arrow key whatever the target (`useToolbar.ts` 78-95, no target check). The brief governs here. Left and Right are left to the field in every text entry (input types text, search, url, tel, email, password, number; textarea; contenteditable). Up and Down are left to the field in a textarea, a contenteditable and a number input. A single-line text field lets Up and Down reach the toolbar. Recorded as difference S-2.
- **D-3 No wrapping.** `focusNext` and `focusPrevious` are called with defaults, so `wrap` is false (`FocusScope.tsx` 960-1010, `useToolbar.ts` 83-94). At an end the key is still consumed (D-6).
- **D-4 Direction comes from the element, not the locale (brief governs the RTL requirement; differs from source).** The source reads `useLocale().direction`, which is `isRTL(locale)` from the I18nProvider (`I18nProvider.tsx` 46), so a `dir` attribute alone does not reverse it. Keel reads the toolbar's computed writing direction (`directionOf(root)`), as `toggle-button-group` does. Recorded as difference S-4. The reversal rule itself is the source's: horizontal only, Right and Left swapped in RTL (`useToolbar.ts` 68, 78-95).
- **D-5 Keys.** Horizontal: ArrowRight and ArrowLeft. Vertical: ArrowDown and ArrowUp (`useToolbar.ts` 78-91). Tab: first candidate on Shift+Tab, last on Tab (96-107). Home and End are not handled, because the source does not handle them (D-5a: the matrix row TOOLBAR-001 (d) proves they are left alone).
- **D-6 Arrow keys are consumed even at an end.** `preventDefault` and `stopPropagation` run whenever an arrow key is a toolbar key (`useToolbar.ts` 119-121), even when no neighbour exists. Tab is never consumed (the source returns before `preventDefault`, 107).
- **D-7 Tab route.** Tab focuses the last candidate, and the browser carries focus out. Shift+Tab focuses the first. The origin is recorded in `last` before the move (`useToolbar.ts` 101), so a later keyboard entry can return to it.
- **D-8 Return restores the last focused item (source 124-146).** On focus entering from outside, if the origin is held and the modality is keyboard (`getInteractionModality()`, source 141; `observeModality`, Keel), focus returns to the origin. `last` is cleared on every entry from outside, as in source 144. A pointer entry does not restore.
- **D-9 Origin recording.** `last` is set on the first focusout to outside, only if none is held (source `onBlur`, 126-130).
- **D-10 Nested toolbars.** Nested is `root.parentElement.closest('[role="toolbar"]')` (source 65, computed at attach and at `refresh()`; the source recomputes on every render). A nested toolbar has role `group`. It registers the same listeners, but they return early while it is nested, and the outer root's capture listener handles the keys first. The outer toolbar then walks its nested descendants too, as the source does (`FocusScope.tsx` walker over the whole subtree).
- **D-11 Role and orientation projections.** Role `toolbar` (outermost) or `group` (nested), `aria-orientation` (always written, source 152), and `data-ui-orientation` in place of the source's `data-orientation` (`Toolbar.tsx` 78; D-015). The default is horizontal (`useToolbar.ts` 58).
- **D-12 Names.** No name is required or written. The host's `aria-label` and `aria-labelledby` stay as the host wrote them (see S-7).
- **D-13 Removal recovery (brief governs; source has no code path).** When the focused element is removed, focus goes to the candidate that followed it, or else the one before it. The candidate set is the same walker. Two paths. (a) Some engines report a `focusout` while the element is still connected: the listener records both neighbours at that moment and sets the state to `focused` with a pending loss. A later task then checks whether the element is still connected. If not, focus goes to the recorded neighbour. (b) Where no `focusout` is sent, a `MutationObserver` (childList, subtree) finds the removal record, reads its siblings, and recovers focus from them. Both paths refuse to touch focus when focus is already inside the toolbar, and both stop with the machine when the toolbar is destroyed.
- **D-14 Scroll into view.** After an arrow move, the target is brought into view as the source does (`scrollIntoViewport`, `scrollIntoView.ts` 150-195). The normal branch scrolls the nearest edge, and if the target moved it centres the toolbar and re-scrolls the target. The scroll-locked branch is simplified (S-8).
- **D-15 Tab, Shift+Tab and the `keydown` capture.** The keydown listener is in the capture phase on the root, as `onKeyDownCapture` is (`useToolbar.ts` 155). Keys whose target is outside the root are ignored (`nodeContains`, 74).
- **D-16 Attachment lifecycle.** Every listener, the observer and the settle task belong to the lifetime or the machine. `destroy()` is idempotent. An options snapshot replaces the whole state, and an omitted orientation is horizontal.
- **D-17 Invalid input.** An orientation other than `horizontal` or `vertical` throws `TypeError` on direct attachment. The element's attribute parse returns undefined for an unknown value, which means the default.

## 4. API mapping

| Source member (aadf9e27) | Keel | Notes |
| --- | --- | --- |
| `AriaToolbarProps.orientation` (`useToolbar.ts` 34, default 58) | option `orientation`; attribute `orientation` (enum) | Default horizontal. |
| `aria-label`, `aria-labelledby` (props 56-57) | native host attributes | Not written; see S-7. |
| `ToolbarRenderProps.orientation` / `data-orientation` (`Toolbar.tsx` 29-36, 78) | `data-ui-orientation` (state extension) | Name change; D-11. |
| `toolbarProps.role` (`useToolbar.ts` 151) | attribute `role` written `toolbar` or `group` | Restored on destroy. |
| `aria-orientation` (152) | attribute `aria-orientation` written | Restored on destroy. |
| `onKeyDownCapture` (155) | `keydown` listener, capture, on root | Machine decides. |
| `onFocusCapture` (156), `onBlurCapture` (157) | `focusin` and `focusout` on root | Bubbling events from descendants are equivalent to the capture handlers here. |
| `ToolbarContext`, `ClassNameOrFunction`, `RenderProps`, `SlotProps`, `slot`, `className`, `style` | native or not applicable | No React API (brief: deferred). No class written. |
| `GlobalDOMAttributes<HTMLDivElement>` and `filterDOMProps` (`Toolbar.tsx` 70, 75) | native host attributes | `id` is left to the host. |
| Element events | none | No `ui-*` event; nothing registered. |

## 5. State machine

One owner, `toolbar`, with states `unfocused`, `focused` and `stopped`. Context: `orientation`, `active` (not nested), `focused` (the element holding focus), `last` (the restore origin), `pending` (a focus loss awaiting its settle task).

| State | Event | Guard | Next | Effects and context |
| --- | --- | --- | --- | --- |
| unfocused | FOCUS_IN | any | focused | `focused` set, `last` cleared; restore focus to `last` if the listener passed one (keyboard entry). |
| unfocused | FOCUS_OUT | any | unfocused | Ignored: focus was not inside. |
| unfocused | KEY (edge) | active | unfocused | `last` set to the target; focus the edge candidate if it is not the target. |
| unfocused | KEY (step) | active | unfocused | Focus the neighbour if any; consume the key. |
| unfocused | RECOVER, SETTLE | any | unfocused | Ignored. |
| focused | FOCUS_IN | internal or entry | focused | `focused` set; `pending` cleared. |
| focused | FOCUS_OUT | related inside | focused | Ignored: internal move. |
| focused | FOCUS_OUT | related outside | unfocused | `focused` and `pending` cleared; `last` set to the element if none held (D-9). |
| focused | FOCUS_OUT | no related target | focused | `pending` set to the element and its neighbours; effect `settle` (a later task). |
| focused | SETTLE | `pending` present, element connected | unfocused | Leave as above. |
| focused | SETTLE | `pending` present, element removed | focused or unfocused | Focus the recorded neighbour in the root, else unfocused (D-13a). |
| focused | SETTLE | no `pending` | focused | Ignored. |
| focused | KEY (edge) | active | focused | As unfocused. |
| focused | KEY (step) | active | focused | Focus the neighbour if any; consume the key. |
| focused | RECOVER | neighbour present | focused | Focus the neighbour; `pending` cleared (D-13b). |
| focused | RECOVER | no neighbour | unfocused | `focused` cleared. |
| any live | OPTIONS | any | same | Orientation replaced. |
| any live | REFRESH | nested | unfocused | `active` false; `focused` and `last` cleared. |
| any live | REFRESH | not nested | same | `active` true. |
| any | DESTROY | any | stopped | Listeners and observer released by the lifetime. |
| stopped | any | any | stopped | Ignored. |

Nested toolbars never reach the focus and key rows: the listeners check `active` before sending. Projection (`commit`) writes role, `aria-orientation` and `data-ui-orientation` on every accepted step and nothing when stopped.

## 6. Ownership

Written, all through the lifetime (restored on destroy): `role`, `aria-orientation`, `data-ui-orientation` (attributes); `data-ui-root` (the lifetime). Restored to the host's value if unchanged since the write.

Owned resources: `keydown` (capture), `focusin` and `focusout` listeners on the root; a `MutationObserver` on the root (childList, subtree); one `life.task` per focus loss (`settle`, counted and cancelled with the lifetime; `SETTLE` is ignored once the machine has stopped); the modality subscription. The machine is stopped by `life.defer`.

Not written: tabindex, style, class, value, `aria-activedescendant`, `aria-labelledby`, `aria-label`. Scroll positions of scroll containers are changed on arrow moves (not attributes, and not restored: the scroll is the user's view, as in the source).

## 7. Acceptance matrix

One test per row. Each test title begins with the row's requirement ID. Variants inside a row run as a loop and name the variant in the assertion message. Total: 31 rows, 31 tests. Per requirement: 001 has 4, 002 has 4, 003 has 3, 004 has 2, 005 has 3, 006 has 2, 007 has 2, 008 has 3, 009 has 3, 010 has 3, 011 has 2.

- **TOOLBAR-001 (a)** Horizontal LTR: ArrowRight and ArrowLeft walk A to C in order, stop at each end without wrapping; role and `aria-orientation` checked.
- **TOOLBAR-001 (b)** Vertical: ArrowDown and ArrowUp move; ArrowRight does not; `aria-orientation` and `data-ui-orientation` both vertical.
- **TOOLBAR-001 (c)** RTL: horizontal arrows reverse (Left forward, Right back); vertical ArrowDown is not reversed.
- **TOOLBAR-001 (d)** Home and End are not toolbar keys: focus stays on the same item.
- **TOOLBAR-002 (a)** Tab and Shift+Tab from the middle input leave to the element after and before the toolbar.
- **TOOLBAR-002 (b)** Tab from the first input focuses the last, then leaves on the same press (two presses: entry, then exit).
- **TOOLBAR-002 (c)** Keyboard return: Tab in, ArrowDown to the second, Tab out, Shift+Tab back lands on the second (the restored origin).
- **TOOLBAR-002 (d)** Engine fact: a button is reached by the native Tab sequence in Chromium and Firefox, and not in WebKit on macOS. Measured, not assumed.
- **TOOLBAR-003 (a)** A disabled and a hidden control are skipped by ArrowRight; focus goes to the next enabled control, and back.
- **TOOLBAR-003 (b)** An `aria-disabled` control is reached (source policy, D-1).
- **TOOLBAR-003 (c)** A control removed before navigation is never reached.
- **TOOLBAR-004 (a)** A single-mode toggle group inside a toolbar has role `radiogroup` and the toolbar's arrows walk through its buttons, and back out.
- **TOOLBAR-004 (b)** Pressing a nested toggle button through `pointerPress` sets its `aria-checked` true and the other false (the group's own selection, unchanged).
- **TOOLBAR-005 (a)** Left and Right in a text input move the caret (3 to 2, then 2 to 3), focus stays in the input, .
- **TOOLBAR-005 (b)** Vertical: ArrowDown in a single-line input moves focus; in a textarea it does not.
- **TOOLBAR-005 (c)** Typed characters and spaces are inserted and focus stays in the input.
- **TOOLBAR-006 (a)** Removing the focused middle control moves focus to the next control; a checkbox elsewhere stays checked.
- **TOOLBAR-006 (b)** Removing the focused last control moves focus to the previous one; the other input keeps its value.
- **TOOLBAR-007 (a)** Two toolbars with different names are each found by their own name, once.
- **TOOLBAR-007 (b)** Arrow keys at the end of one toolbar do not move focus into the next.
- **TOOLBAR-008 (a)** An orientation set as a property before attachment is used from the first attach (ArrowDown moves).
- **TOOLBAR-008 (b)** A complete snapshot replacement applies synchronously; an empty snapshot returns to horizontal (both attributes checked in the same task).
- **TOOLBAR-008 (c)** An unknown `orientation` attribute falls back to horizontal, and ArrowRight still moves.
- **TOOLBAR-009 (a)** After a disconnect and reconnect, one ArrowRight moves exactly one item (a duplicated listener would move two).
- **TOOLBAR-009 (b)** On a direct attachment: a second attach throws "already attached", and `destroy()` twice and an `update()` and `refresh()` after it write nothing.
- **TOOLBAR-009 (c)** Removing a toolbar that holds focus leaves focus on the page; no recovery moves it into the detached toolbar.
- **TOOLBAR-010 (a)** Two sibling toolbars keep separate orientations and separate navigation.
- **TOOLBAR-010 (b)** A nested toolbar has role `group`; its items are walked by the outer toolbar's arrows (inner, inner, then the outer item after).
- **TOOLBAR-010 (c)** Destroy restores the host's own `role` and `aria-orientation`, and keeps a `data-*` attribute the host added while attached.
- **TOOLBAR-011 (a)** The same keyboard scenario run twice on one page gives the same results.
- **TOOLBAR-011 (b)** A vertical and a horizontal scenario, run in the order V, H, V and then H, leave no residue (orientation is always the current one).

Results: Chromium 31 of 31, Firefox 31 of 31, WebKit 31 of 31 (the final run is recorded in the report file).

## 8. Source differences and evidence gaps

Differences from the source, all recorded:

- **S-1 Home and End.** Not handled, as the source does not handle them. Kept.
- **S-2 Text-field keys (D-2).** The source intercepts all arrows. Keel leaves the field's own keys alone, as the brief requires (line 49, TOOLBAR-005). A possible later refinement is to move out only when the caret is at the edge; not proposed here, because it changes the brief's model.
- **S-3 Removal recovery (D-13).** The source has no removal handling. The brief requires it (CHILDREN_CHANGE row).
- **S-4 Direction (D-4).** The source reads the locale's direction; Keel reads the element's writing direction, as `toggle-button-group` does. Recorded so the orchestrator can decide whether a locale-based option is wanted later.
- **S-5 Data attribute name.** `data-orientation` (source) becomes `data-ui-orientation` (D-015).
- **S-6 Nested detection timing.** Evaluated at attach and at `refresh()`, not on every render (source 64-66).
- **S-7 `aria-labelledby` with `aria-label`.** The source drops `aria-labelledby` when `aria-label` is given (`useToolbar.ts` 154). Keel does not edit host naming attributes, so when a host gives both, the browser's accessible name uses `aria-labelledby` first. Proposal: document that a host should give one naming attribute. Not implemented.
- **S-8 Scroll-locked branch.** `scrollIntoViewport`'s scroll-locked branch (`scrollIntoView.ts` 170-195) uses `getScrollParents` and `scrollRectIntoView`. Keel uses a simpler nearest-edge pass over the scrolling ancestors inside the toolbar, and does not centre the toolbar in that branch. Not exercised by a test.
- **S-9 Visibility fallback.** Where `checkVisibility` is missing, Keel uses `getClientRects().length`. The source walks styles (`isElementVisible.ts`). All three test engines have `checkVisibility`, so the fallback is not exercised.
- **S-10 Shadow DOM and inert.** The source's `ShadowTreeWalker` and `getActiveElement` traverse shadow roots; Keel's walker does not. `inert` is honoured in both.
- **S-11 Hidden-select attribute.** The source's `data-react-aria-prevent-focus` check is omitted, because Keel has no hidden select.

Evidence gaps:

- The matrix uses keyboard input, programmatic focus and `pointerPress` (one nested toggle case). It has no touch, no pointer-entry return test (D-8 pointer case), and no screen-reader check.
- Which removal path ran in each engine (D-13a or D-13b) was not instrumented. Both paths are covered by the same test rows, which pass in all three engines.
- The scroll-locked branch (S-8) and the shadow-root behaviour (S-10) have no case.
- Nested toolbar detection is tested only when the outer toolbar has attached first. Attaching in the reverse order is not tested.
- The engine fact row (TOOLBAR-002 (d)) uses buttons. WebKit's behaviour is recorded as measured on macOS only.
- Verification level: local browser integration (the built element and behaviour bundles, served by the harness, driven by Playwright in three engines). Not a deployed or app-level end-to-end test.

## Orchestrator review (revision 1)

- Accepted: arrow keys walk focusable descendants with no roving tab index (useToolbar.ts 72-122), no Home or End (the source has none; TOOLBAR-001 (d)), text-entry keys kept (brief line 49), focus recovery on child removal (brief), RTL from the computed direction, `data-ui-orientation` (D-015).
- Item 7 accepted as a recorded difference: the source drops `aria-labelledby` when `aria-label` is given (useToolbar.ts 154); Keel leaves host naming alone, so hosts give one naming attribute.
