# TagGroup implementation contract

Revision 1, drafted by the `tag-group` worker (attempt `tag-group-1`). State: `drafting`, awaiting orchestrator review. Source commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`.

## 1. Identity

- Tag: `ui-tag-group`. Canonical controller: `src/behaviours/tag-group/index.ts` (`attachTagGroup`), types in `types.ts`, locale table in `strings.ts`. Element adapter: `src/elements/tag-group.ts`.
- Owned parts: `TagGroup` (the host, `data-ui-root="tag-group"` while attached), `TagList` (`data-ui-part="list"`, required), `Tag` (`data-ui-part="item"`, one per key). Optional parts: `label`, `description`, `empty`, and per tag `remove` and `link`.
- Closest integrated family: **grid-list**. Its decisions are followed where they apply: shared collection model and `scanCollection` (grid-list contract, A-2 and K08), roving tabindex, `aria-live` while focus is inside, `ui-remove-request` as the removal channel, and the `disallowEmptySelection`/`escapeKeyBehavior` vocabulary. The tag group does not reuse the grid-list controller: its drag-and-drop, virtual layout, action and section machinery would be dead weight, and the orchestrator's brief asks for a removal and focus-recovery owner that grid-list does not have.
- Dependencies: none. Shared services used: `collection.ts`, `collection-model.ts`, `controller.ts`, `machine.ts`, `navigation.ts`, `press.ts` (K02), `modality.ts`, `state.ts`, `events.ts`, `locale.ts`.

## 2. Anatomy

Plain HTML, no React, no CSS:

```html
<ui-tag-group selection-mode="multiple" allows-removing>
  <span data-ui-part="label" id="tags-label">Recipients</span>
  <div data-ui-part="list">
    <span data-ui-part="item" data-ui-key="alice">
      Alice
      <button type="button" data-ui-part="remove">Remove</button>
    </span>
    <span data-ui-part="item" data-ui-key="bob" data-ui-disabled>Bob</span>
  </div>
  <span data-ui-part="description">Pick people</span>
  <span data-ui-part="error" hidden>Choose at least one</span>
  <span data-ui-part="empty" hidden>No recipients</span>
</ui-tag-group>
```

A tag with a link puts a native anchor inside the item: `<span data-ui-part="item" data-ui-key="x"><a data-ui-part="link" href="/x">X</a> <button data-ui-part="remove">…</button></span>`.

Plain JavaScript:

```js
import { attachTagGroup } from '@keel/design-system/behaviours/tag-group';
const handle = attachTagGroup(root, { selectionMode: 'multiple', allowsRemoving: true, onRemove: ({ keys }) => { /* remove keys from your data */ } });
```

The element form is `<ui-tag-group>` with `.options`, the same options as attributes (below), and the events in §4.

## 3. Decisions

Each decision names the source line it follows (pinned React Aria files, fetched read-only) or the brief line that overrides it.

1. **Selection defaults.** `selectionMode` defaults to `none`, `selectionBehavior` to `toggle` (`useTagGroup.ts` line 60 to 62), `escapeKeyBehavior` to `clearSelection` (`useTagGroup.ts` line 76 to 78). Selection is applied by the shared `resolveSelect` (`collection-model.ts`), which is the same algebra grid-list uses.
2. **Links are not selectable.** `linkBehavior: 'override'` (`useTagGroup.ts` line 130). A tag with a link part has no `aria-selected`; its link is an action.
3. **Tab order and arrows.** Horizontal arrows and Home/End/PageUp/PageDown move focus with wrap (`useTagGroup.ts` line 129, `shouldFocusWrap: true`), skipping disabled tags. Tab leaves through the focused tag's remove button and then the group (`keyboardNavigationBehavior: 'tab'`, line 131). Roving tabindex follows `useTag.ts` lines 106 to 111: the focused enabled tag is `0`; when nothing has been focused every enabled tag is `0`; the list is `0` only while nothing is focused (`useSelectableCollection.ts` line 752).
4. **Pointer selection through the shared press rules.** Every press runs through `interpretPress` (`collection-model.ts`), which is the source `useSelectableItem` interpretation: a mouse press selects on press start unless the tag acts, a touch, pen or virtual activation selects or acts on activation, and a keyboard press starts on Space and completes on Enter (source press semantics). Presses that start on a remove button or a link belong to that control (`press.ts` `accepts`, decision D-063). The intent `action` runs decision 27; `select` runs the shared `resolveSelect`.
5. **Removal request.** Delete and Backspace on a tag, and a click on its remove button, emit one cancelable `ui-remove-request` `{keys, reason, originalEvent}` (`events.ts`, registered). Keys: the focused tag alone, or, when the focused tag is selected, every selected present tag in collection order (`useTag.ts` lines 78 to 91). The remove button removes only its own tag (`useTag.ts` line 129). Reason is `keyboard` for Delete, Backspace and a keyboard-activated button, `pointer` for a mouse click. Removal is offered only when `allowsRemoving` is set (see decision 15).
6. **Disabled tags.** A disabled tag (`disabledKeys` option, or host `data-ui-disabled`, `disabled`, `aria-disabled="true"`) cannot be selected, navigated to, removed or activated. Its remove button is natively disabled. This follows `useTag.ts` line 74 (`isDisabled`) and suppresses only the operations that source lists.
7. **Pending removal and focus recovery.** An accepted request moves the group to `awaiting-collection` with a pending record: the requested keys, the surviving tag chosen at request time (the next survivor in order, else the previous one, `collection-model.ts` `recoverFocusedKey` rule), and whether focus was inside. The tag stays in the DOM until the host removes it. When every requested key is gone, the selection is repaired and focus moves to the surviving key, or to the list when none is left (`useTagGroup.ts` lines 143 to 150, focus the container when the last tag goes). Recovery is by key, so host reordering does not misdirect it.
8. **Refusal.** A cancelled request returns to `ready` with no pending record. Nothing is removed and focus is untouched.
9. **Superseding.** A focus change, another selection, Escape, Select all, or a second removal request supersedes a pending removal. The newest request wins.
10. **Selection repair after removal.** Uncontrolled selection drops the removed keys once the host has removed them and emits `ui-value-change` with `reason: 'remove'`. Controlled selection is the host's to update; the controller does not prune it. Keys whose tags are absent but not removed by a request are kept (the shared collection rule).
11. **Selection notifications.** Uncontrolled selection changes emit `ui-value-request` (cancelable, `onSelectionChange`), then on acceptance `ui-value-change` (`onSelectionCommit`). Controlled selection emits the request only. `update()` never emits a committed-change event.
12. **Empty state.** The list carries the `empty` state token when it has no tags and `role="group"`; `role="grid"` otherwise (`useTagGroup.ts` line 156). The `empty` part shows only while the list is empty (`TagGroup.tsx` lines 265 to 271).
13. **Live region.** `aria-live="polite"` while focus is inside the group, `off` otherwise, with `aria-atomic="false"` and `aria-relevant="additions"` (`useTagGroup.ts` lines 157 to 159). Focus-within is measured with native `focusin`/`focusout` (lesson 3).
14. **Accessible names.** The list is named by the `label` part through `aria-labelledby`, and described by the `description` part (`useTagGroup.ts` lines 120 to 123, `labelElementType: 'span'`). The remove button's name is `Remove` (localised) and its `aria-labelledby` is its own id plus the tag's id (`useTag.ts` lines 125 to 126), which gives "Remove Alice".
15. **Removal is a capability, not a state.** `allowsRemoving` is an attribute (`allows-removing`) or option, not a token. A DOM element cannot see whether a listener exists, so the source's `onRemove !== undefined` test (`useTag.ts` line 141, `data-allows-removing` in `TagGroup.tsx` line 376) is expressed as an explicit option. The state tokens are `selected`, `disabled` and `highlighted` (`highlighted` is the focused tag; the shared vocabulary in `docs/component-kit/reference/react-aria-audit.md` line 241 defines it as the current navigation target).
16. **Removal description.** When removal is offered and the last input was keyboard or virtual, each tag's `aria-describedby` references one controller-owned hidden span holding the localised `removeDescription` (`useTag.ts` lines 100 to 104 compute the description; line 134 merges the id). The reference is written with `life.tokens` (D-068), so a host's own description tokens survive. The span is created on attach and removed on destroy. Placement differs from the source: `useDescription.ts` lines 20 to 56 append a hidden `div` to `document.body` (line 39) and reuse it by text. Keel keeps it inside the host so that the lifetime owns it and destroy removes it. This is difference D-F.
17. **Row and cell.** Each tag has `role="row"` and `aria-selected` when it can be selected, and `aria-disabled="true"` when disabled (`useGridListItem.ts` lines 418, 426, 429). The source wraps tag content in a `gridcell` (`useGridListItem.ts` line 463); Keel does not add a wrapper because the anatomy is authored by the host. See §8, gap G1.
18. **Links.** A same-origin, plain, un-targeted link activation emits cancelable `ui-navigate-request` (`events.ts`, registered; decision D-071). Cancelling prevents the native navigation. Modified clicks, `target` other than `_self`, `download` and cross-origin links are left to the browser. A disabled tag's link is not followed.
19. **Locales.** All 34 locales of `packages/react-aria/intl/tag/*.json` at the pinned commit are carried in `strings.ts` (generated once from those files, data unchanged). Lookup matches grid strings: exact locale, then same language, then English. `messages` overrides any key.
20. **Static tags.** Static tags are ordinary content with no role, no tab stop and no listener (TAG-GROUP-001). The controller only acts inside a `ui-tag-group` root.
21. **Attachment rules.** Invalid markup (missing list, duplicate `data-ui-key`) throws before any resource is acquired, so the attachment releases cleanly; the element reports the error and stays `data-ui-ready="false"`. A missing list is waited for, not reported (`base.ts` projects readiness).
22. **Options snapshot.** `update()` replaces the complete snapshot. Omitted fields revert to defaults. Switching between controlled and uncontrolled selection is rejected and leaves state unchanged.
23. **Nested instances.** Parts and keys inside a nested instance root belong to that instance (`owned`, `boundaryOf` in `controller.ts`). Key events inside a nested instance are ignored by the outer group.

24. **Navigation keys beyond the arrows.** Home and End move to the first and last enabled tag (`useSelectableCollection.ts` lines 435 and 436). PageUp and PageDown move a page, which the shared `moveIndex` clamps to the ends (`navigation.ts`, `pageNext` and `pagePrevious`). The pinned `ListKeyboardDelegate` computes page moves from item rectangles (`getKeyPageBelow`, `getKeyPageAbove`); for a single row of tags its result is the furthest tag in that direction, which the clamp reproduces. This is the one place where the evidence is the algorithm, not a measured geometry (gap G8).
25. **Right-to-left.** Horizontal arrows follow the group's direction, which the source reads from `useLocale` (`useTagGroup.ts` lines 109 and 115, `ListKeyboardDelegate` `direction`). Keel reads the computed direction of the list (`directionOf`), so `dir="rtl"` on any ancestor reverses the arrows.
26. **Typeahead.** A printable key searches the tags forward from the focused tag, wrapping, using the tag's text (`data-ui-text`, or its text without the remove button). The source does the same with `useTypeSelect` (`useTypeSelect.ts` lines 73 to 81, `getKeyForSearch` from the start key). The shared `createTypeahead` holds the buffer for one second.
27. **Select all and Escape.** Ctrl or Cmd+A selects every enabled tag, and only in a multiple group (`useSelectableCollection.ts` lines 350 to 357, `selectionMode === 'multiple'`). Its request reason is `select-all`. Escape clears the selection unless `escapeKeyBehavior` is `none`; the default is `clearSelection` (`useTagGroup.ts` lines 76 to 78; `useSelectableCollection.ts` line 365). Its reason is `escape`. Both follow the shared selection request protocol, so a host can refuse them.
28. **Action tags (onAction).** A tag marked `data-ui-action` acts on activation, using the grid-list action marker. Its activation is the press intent `action` from decision 4, so it follows the source rule that an action replaces selection only when the tag is not selected (or with `selectionBehavior: replace`). The controller emits `ui-action` on the tag with `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey, originalEvent?}` (D-046). Reasons are `pointer`, `touch`, `pen`, `keyboard` and `virtual`. A double-click reason does not exist for a tag. Sources: `TagProps.onAction` (`TagGroup.tsx` lines 316 to 319), and the group-level `onAction` picked from `AriaGridListProps` (`useTagGroup.ts` line 52). Difference D-G: activating a tag's link is a navigation, reported as `ui-navigate-request` (decision 18), not as `ui-action`.
29. **shouldSelectOnPressUp.** Option `shouldSelectOnPressUp`, attribute `select-on-press-up`, default off (`useTagGroup.ts` lines 63 to 64). With the default, a mouse press selects on press start, before the button is released. With the flag, the mouse selects on release, through the click (`interpretPress` with `pressUp`). A keyboard press is unaffected by the flag. The test cases hold the button down to show the difference.
30. **Error message.** The `error` part is the Keel marker for a field's error text (the checkbox-group contract's `FieldError` part, `[data-ui-part="error"]`). The list's `aria-describedby` references the description and then the error, each only when rendered (`useField.ts` lines 52 to 57: description id, then error message id, then the host's own). A part with `hidden` is not referenced. A part without an id gets a generated id, removed on destroy. Source: `TagGroupProps` takes `errorMessage` through `AriaTagGroupProps` (`useTagGroup.ts` line 68) and `useTagGroup` wires `errorMessageProps` (line 137 to 165). `aria-invalid` is not written; gap G5.

## 4. API mapping

| Source member (`TagGroupProps`, `AriaTagGroupProps`, `TagProps`, `TagListProps`) | Keel option | Attribute | Event or token | Note |
| --- | --- | --- | --- | --- |
| `selectionMode` | `selectionMode` | `selection-mode` | `aria-selected`, `aria-multiselectable` | default `none` |
| `selectedKeys` / `defaultSelectedKeys` | `selectedKeys` / `defaultSelectedKeys` | none (structured) | `ui-value-request`, `ui-value-change` | `'all'` accepted; uncontrolled survives reconnect |
| `selectionBehavior` | `selectionBehavior` | `selection-behavior` | none | default `toggle` |
| `shouldSelectOnPressUp` | `shouldSelectOnPressUp` | `select-on-press-up` | none | decision 29 |
| `disallowEmptySelection` | `disallowEmptySelection` | `disallow-empty-selection` | none | shared model |
| `disabledKeys` | `disabledKeys` | none | `aria-disabled`, `data-ui-state~=disabled` | structured |
| `escapeKeyBehavior` | `escapeKeyBehavior` | `escape-key-behavior` | none | default `clearSelection` |
| `onRemove(Set<Key>)` | `onRemove` | none | `ui-remove-request` `{keys, reason, originalEvent?}` | cancelable |
| `allowsRemoving` (Tag capability) | `allowsRemoving` | `allows-removing` | none | capability, see decision 15 |
| `onAction` (TagProps line 319) | `onAction` | none | `ui-action` on the tag | decision 28 |
| `onHoverStart`, `onHoverEnd`, `onHoverChange` | not implemented | none | none | gap G3 |
| `Label` | `label` part | none | `aria-labelledby` on list | |
| `Text slot="description"` | `description` part | none | `aria-describedby` on list | |
| `renderEmptyState` | `empty` part | none | `data-ui-state~=empty`, `hidden` | |
| `textValue` | `data-ui-text` | none | typeahead label | defaults to tag text without the remove button |
| `Button slot="remove"` | `remove` part | none | `click` | native button |
| `href` (LinkDOMProps) | `link` part (anchor) | none | `ui-navigate-request` | decision 18 |
| `messages` (Keel) | `messages` | none | none | overrides locale strings |
| `errorMessage` | `error` part | none | `aria-describedby` on list | decision 30 |
| inherited DOM members (`id`, `aria-*`, `className`) | native | native | native | host-owned; the controller never writes them on the host |

## 5. State machine

One owner, `defineMachine`/`createOwner` with id `tag-group`. Context: normalised model, collection snapshot, labels, selection, focused key, pending removal and a serial number.

| State | Event | Guard | Next state | Effects and ownership |
| --- | --- | --- | --- | --- |
| ready or awaiting | SCAN | no pending, or some pending keys remain | same | Recover focused key by `recoverFocusedKey`; store the new snapshot |
| awaiting | SCAN | every pending key gone | ready | Prune selection (uncontrolled); focus the pending target or the list if `focusWithin`; emit `ui-value-change` (`remove`) if the selection changed |
| ready or awaiting | OPTIONS | controlled mode unchanged | same | Replace the model; take a controlled selection snapshot |
| ready or awaiting | OPTIONS | controlled mode changed | same (rejected) | No change |
| ready or awaiting | FOCUS (key) | key present and changed | ready | Highlight key; supersede any pending removal |
| ready or awaiting | FOCUS_TO / MOVE / TYPE | target enabled | ready | Focus target (effect); supersede pending |
| ready or awaiting | PRESS (start or press) | key enabled; `interpretPress` gives `select` or `action` | same | Focus key; `select`: request selection through `resolveSelect`; `action`: emit `ui-action` (tags with `data-ui-action` only) |
| ready or awaiting | ANSWER_SELECTION | accepted and uncontrolled | same | Commit selection; emit `ui-value-change` |
| ready or awaiting | ANSWER_SELECTION | refused or controlled | same | No change |
| ready or awaiting | SELECT_ALL / ESCAPE | selection changes | same | Request selection (reason `select-all` or `escape`) |
| ready or awaiting | ACTIVATE | key is an enabled link | same | Click the anchor (effect) |
| ready | REMOVE (key) | removal offered; tag enabled and present | awaiting-collection | Record pending (keys, survivor, focusWithin); request removal (effect) |
| awaiting | REMOVE (key) | as above | awaiting-collection | Supersede the earlier pending record |
| awaiting | ANSWER_REMOVE (id) | accepted and id current | awaiting-collection | None: the host removes the tags |
| awaiting | ANSWER_REMOVE (id) | refused and id current | ready | Clear pending; focus untouched |
| any | ANSWER_REMOVE (stale id) | id not current | same | Ignored (superseded) |
| any | DISCONNECT | always | stopped | Owner stops; resources released by the lifetime |

Stale callbacks after `stop()` are counted and dropped by the owner (`machine.ts`).

## 6. Ownership

The lifetime (`lifetime(root, 'tag-group')`) owns every attribute and style it writes. Restoration on destroy is conditional: a value the host changed after the controller's last write is left alone (`controller.ts`).

| Element | Attribute or token | Written when | Restored |
| --- | --- | --- | --- |
| host | `data-ui-root="tag-group"` | attach | removed on destroy |
| list | `role` (`grid` or `group`), `aria-multiselectable` (grid and multiple), `aria-atomic`, `aria-relevant`, `aria-live`, `tabindex` | every projection | restored |
| list | `aria-labelledby`, `aria-describedby` (tokens) | every projection | owned tokens removed |
| list | `data-ui-state` tokens (`empty`) | every projection | restored |
| empty part | `hidden` | every projection | restored |
| tag | `id` (only when absent), `role="row"`, `tabindex`, `aria-selected`, `aria-disabled`, `data-ui-state` tokens (`selected`, `disabled`, `highlighted`), `aria-describedby` (token) | every projection | restored; a generated id is removed |
| remove part | `id` (only when absent), `aria-label`, `aria-labelledby` (tokens), `disabled` | every projection | restored |
| label, description parts | `id` (only when absent) | attach | restored |
| host child | one hidden `span` (the removal description), `id` | attach | removed |

No style property is written. The style ownership table is empty. Listeners, the mutation observer, press handles and the modality observer all belong to the lifetime or a child scope.

## 7. Acceptance matrix

The spec is `tests/browser/tag-group.spec.js`. Each case title starts with the requirement ID. Variants are loops. The total is **63 cases**, run once per engine (Chromium, Firefox and WebKit, one worker). Requirements 101 to 105 are added by this contract (the rule for contract-added requirements in the conventions): no brief requirement covers navigation keys, selection keys, actions, press timing or the error part.

| Requirement | Cases | Covers |
| --- | --- | --- |
| TAG-GROUP-001 | 6 | static tags are plain content and tab past; grid named by label; group when empty; empty part visible; aria-selected and aria-multiselectable across none, single and multiple |
| TAG-GROUP-002 | 4 | first, middle, last and only tag removal; focus recovers by key or to the list |
| TAG-GROUP-003 | 2 | focused selected tag removes the whole selection once; unselected focused tag removes only itself and keeps selection |
| TAG-GROUP-004 | 2 | refused removal keeps DOM, focus and events; delayed removal keeps the tag until the host removes it, then focuses the next survivor |
| TAG-GROUP-005 | 4 | Delete, Backspace, mouse click on the remove button, keyboard Enter on the remove button each give one request with the right reason |
| TAG-GROUP-006 | 4 | remove button on a linked tag removes without navigating or selecting; plain link click navigates once without selecting; cancelled navigation keeps the address; synthetic modified click is left to the browser |
| TAG-GROUP-007 | 3 | disabled tag: no key removal, remove button disabled; arrows skip disabled tags and disabled tags do not select; without `allows-removing` no request but selection works |
| TAG-GROUP-008 | 2 | reordered survivors still receive focus by key; a second request supersedes the first |
| TAG-GROUP-009 | 2 | empty part is not a tag and hides when tags arrive; exactly one live region, polite only while focused |
| TAG-GROUP-010 | 6 | options before connection; late list part becomes ready; complete options replacement reverts defaults; synchronous refresh; duplicate keys reported and not ready; one request after a late attachment |
| TAG-GROUP-011 | 4 | fixture replacement leaves no owned markers; disconnect and reconnect keep selection; second attachment refused; obsolete handle cannot move focus |
| TAG-GROUP-012 | 3 | two groups isolated; nested group's tags do not belong to the outer group; destroy restores only own writes and keeps a later host write |
| TAG-GROUP-013 | 3 | the same removal repeats identically across unmounts (two runs) and in a reverse-order run without stale requests |
| TAG-GROUP-101 | 6 | Home; End skipping a disabled last tag; PageDown and PageUp clamping to the ends; right-to-left arrows; typeahead from the focused tag; typeahead wrapping |
| TAG-GROUP-102 | 4 | Ctrl+A selects all in a multiple group; Ctrl+A does nothing in a single group; Escape clears with one `escape` change; `escape-key-behavior="none"` keeps the selection |
| TAG-GROUP-103 | 3 | Enter on an action tag emits one keyboard `ui-action` and selects nothing; a pointer click emits a pointer `ui-action`; Enter on a plain tag selects and emits no action |
| TAG-GROUP-104 | 2 | default selects on press start while the button is held; `select-on-press-up` selects only on release, with one value request |
| TAG-GROUP-105 | 3 | a rendered error is referenced after the description; a hidden error is not referenced; an error without an id receives one and is referenced |

Every case passed in Chromium, Firefox and WebKit in the final run. The shared harness checks, after each case, that no listener, observer, timer or owned attribute remained (`expectReleased`, the document baseline, and the uncaught-error collector).

## 8. Source differences and evidence gaps

**Source differences (deliberate).**

- D-A: Keel's anatomy has no `gridcell` wrapper (decision 17). The row carries `role="row"` and no cell, which the source avoids. Accessibility-tree validity of a row without a cell is not measured.
- D-B: Removed keys are taken from the selection only when the host removes them, and only the present selected keys are requested. The source requests `selectedKeys` as held, which can include absent keys.
- D-C: The controller never prunes a controlled selection (decision 10).
- D-D: `allowsRemoving` is an explicit attribute and option, because the DOM cannot show whether a listener exists (decision 15).
- D-E: Link activations use `ui-navigate-request` (decision 18), a Keel addition for client-side routing (D-071).
- D-F: The removal description sits inside the host, not in `document.body` (decision 16).
- D-G: A tag's link activation is a navigation, not a `ui-action` (decision 28).

**Evidence gaps (not tested, so not claimed).**

- G1: No assistive-technology measurement. Roles, names and descriptions are checked as attributes and through Playwright's role locators; the accessible description of the removal hint is not read back.
- G3: Hover and the pressed state are not implemented; the source has both. `shouldSelectOnPressUp` and `onAction` are now implemented (decisions 28, 29).
- G4: The React render props are outside this contract (brief: React rendering APIs are deferred).
- G5: `aria-invalid` is not written, so a group's invalid state is not announced by the controller. The pinned `TagGroup` props shown in the audit do not include a validation state; this is not verified against every `useField` path.
- G6: No visual or styling check. The component writes no styles, so there is nothing to see beyond attributes.
- G7: Only the component harness was exercised (local integration, real input, built bundle). No application or deployed flow was run.
- G8: PageDown and PageUp are checked against the clamped result on a single row. The pinned delegate's rectangle-based page move was not measured in a browser layout.
**Evidence gaps (not tested, so not claimed).**

- G1: No assistive-technology measurement. Roles, names and descriptions are checked as attributes and through Playwright's role locators; the accessible description of the removal hint is not read back.
- G2: Typeahead, Home, End, PageUp, PageDown, RTL arrows, Ctrl and Cmd+A, and Escape are implemented but have no case. They need cases before they are claimed.
- G3: Hover, pressed and `shouldSelectOnPressUp` are not implemented; the source has them.
- G4: `onAction`, `renderEmptyState` as a render function, and the React render props are outside this contract (brief: React rendering APIs are deferred).
- G5: `errorMessage` and its `aria-errormessage` are not implemented.
- G6: No visual or styling check. The component writes no styles, so there is nothing to see beyond attributes.
- G7: Only the component harness was exercised (local integration, real input, built bundle). No application or deployed flow was run.

## Orchestrator review (revision 1)

- Accepted: D-A to D-G; `ui-navigate-request` for tag links (D-071); the removal hint as a controller-owned `<span hidden>` inside the host, referenced with `life.tokens` (D-068; the source appends to `document.body`, D-F); contract requirements TAG-GROUP-101 to 105 for keyboard, select-all and Escape, `onAction`, `shouldSelectOnPressUp` and the error part.
- Gaps: hover and pressed states, `aria-invalid`, multi-row paging, screen-reader reading.
