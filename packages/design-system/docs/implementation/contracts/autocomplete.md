# Autocomplete contract

Revision 1 (worker proposal, for orchestrator freeze). Family `autocomplete`, tag `ui-autocomplete`, owned part `Autocomplete`. Brief: `docs/component-kit/components/autocomplete.md`. Source: React Aria at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`, cited as `RA:<file> <lines>` (`useAutocomplete.ts` is `packages/react-aria/src/autocomplete/`, `useAutocompleteState.ts` is `packages/react-stately/src/autocomplete/`, `Autocomplete.tsx` is `packages/react-aria-components/src/`).

## 1. Identity

- Tag: `ui-autocomplete`. Element: `src/elements/autocomplete.ts`. Controller: `src/behaviours/autocomplete/index.ts` with `types.ts`. Exports: `attachAutocomplete`, `autocompletePartsComplete`, `autocompleteStructure`, `containsFilter`, `AutocompleteStructureError`, and the types.
- Closest integrated family: `combobox` (virtual focus over a listbox, filtering, request events, blur releases the highlight, `preserve` of an uncontrolled query). Its decisions and its `blurRule` are followed where the source differs (§3).
- Dependencies: the `listbox` behaviour, composed through its public export `attachListBox` (`src/behaviours/listbox/index.ts`). Nothing else. No shared file changed.
- Recorded as a dependency, not a shared change: the element uses `emit`, `register` and `UiElement`, unchanged.

## 2. Anatomy

```html
<ui-autocomplete>
  <input data-ui-part="input" aria-label="Search fruit">
  <div data-ui-part="collection" aria-label="Fruit">
    <div data-ui-part="item" data-ui-key="apple">Apple</div>
  </div>
</ui-autocomplete>
```

The root has no role and no owned part of its own (RA:Autocomplete.tsx 99-121 renders a provider with no DOM). The collection is a ListBox: the listbox behaviour writes its `role`, `aria-selected`, `tabindex` and state tokens. Initialisation: `document.querySelector('ui-autocomplete').options = {...}`, then the element connects. Plain JavaScript only; a function (filter, callbacks) is supplied as a property, never an attribute.

## 3. Decisions

1. **Composition, not reimplementation.** The collection is `attachListBox(collection, …)` with `virtualFocus: {owner: input}`, unless `disableVirtualFocus`. Selection, actions, typeahead and the successor rule belong to the listbox. The closest family makes the same call (combobox passes `virtualFocus: { owner: input }` to its listbox).
2. **Owner split.** One flat machine Q owns the query (§5). The listbox owns the collection. They talk through `refresh`, `highlight`, `activateHighlighted`, `focusedKey`.
3. **No default filter.** Without `filter`, nothing is hidden (RA:useAutocomplete.ts 485-494 returns `true`). The hook passes the current `inputValue` to the filter whatever it is (RA 485-494), so `''` reaches the filter too.
4. **Filter mechanism.** Non-matching items get an owned `hidden` attribute and sections with no visible item are hidden too. Host-hidden items are never matched or restored. The listbox snapshot reads `hidden` as "not rendered" (`listbox/index.ts` `isRenderedWithin`, and `collection-model.ts` `recoverFocusedKey` 268-283), so the collection's own navigation and the documented successor rule apply. This satisfies "filtering updates the collection snapshot, not just CSS visibility".
5. **One pass per accepted change.** A pass runs only when the accepted query, the item keys and texts, or the filter identity changed (`filterPass` signature). A refresh from a host mutation therefore does not re-run the filter. This makes AUTOCOMPLETE-001(b) exact.
6. **Forward and backward typing.** After an accepted typed change: `insertText`, `insertCompositionText` or `insertFromComposition` with `disableAutoFocusFirst` false highlights `first` (RA:useAutocomplete.ts 298-306). Any other input type containing `insert`, `delete` or `history` releases the highlight (RA 307-313, which also covers `disableAutoFocusFirst`). A host update (`origin none`) changes the highlight only through the listbox successor rule.
7. **Non-virtual mode.** In actual-focus mode typing never moves DOM focus. RA useSelectableCollection.ts 546-557 registers the first-item focus listener only when `shouldUseVirtualFocus`, so the source moves no focus either. The highlight calls are no-ops in that mode (`listbox.highlight` requires virtual focus).
8. **Keys (virtual mode).** Down and Up: `next` and `previous`. With nothing highlighted they start from the listbox's first or last item. RA 399-404 dispatches the collection's focus event without a strategy and leaves the choice to the collection. Page Up and Page Down: `pageNext` and `pagePrevious`. Home and End go to `first` and `last`, except Shift+Home and Shift+End with nothing highlighted, which keep their text meaning (RA 377-379). Enter with a highlight: `preventDefault` and `activateHighlighted(event)` (RA 442-448 dispatches a click; the listbox performs its own selection or action). Enter without a highlight is the field's own key. Space and Tab are not handled (RA 359-368). Escape is not handled (see §8).
9. **Left and right release the highlight** (combobox `keydown` ArrowLeft/ArrowRight, `combobox/index.ts` 890). **Source difference:** RA 385-394 keeps the focused key for later navigation; Keel releases it, as combobox does.
10. **Blur releases the highlight** (combobox `blurRule`, `combobox/index.ts` 681, calls `listbox.highlight(null)`). **Source difference:** RA 498-527 keeps the last focused item and restores it on refocus. Keel releases it, for combobox parity.
11. **Pointer.** A primary-button, non-touch press on the input releases the highlight and does not move focus (RA 533-546; touch excluded at 537, which Keel also does).
12. **Modifiers.** Keydowns with Alt, Ctrl or Meta are ignored, so shortcuts keep their native meaning. RA 347-349 handles Ctrl+A early and forwards other combinations. **Difference:** a brief requirement (preserve selection shortcuts).
13. **Composition.** While composing (`compositionstart` … `compositionend`), no request, no filter pass, no highlight and no DOM value write happen. The end of composition is one proposal with `reason: 'composition'` and `inputType: 'insertCompositionText'`. A trailing `input` event with the same text is a no-op. Keys with `isComposing` are ignored (RA 329-331). Keel also ignores keyCode 229 and `Process`, which some engines send during composition instead. **Difference:** RA 295-323 filters on every change during composition. The brief governs.
14. **Query state and control mode.** `inputValue` present means controlled, fixed for the attachment (an `update` that changes the mode throws `AutocompleteStructureError` and leaves state unchanged, convention §4). Otherwise the query is uncontrolled, starting from `defaultInputValue`. An accepted request commits the query and reconciles once. A refused request (`preventDefault` on `ui-input-request`) reverts the input text to the accepted query. **Difference:** RA useAutocompleteState.ts 61-65 relies on `useControlledState`, where a host echoes the value. Keel commits on acceptance and lets the host overwrite the query with `update`.
15. **Request event.** `ui-input-request` (registered, cancelable, `UI_EVENTS` in `src/internal/events.ts`). Detail `{value, reason: 'input' | 'composition', inputType, originalEvent?}`. Cancelling is refusal. No committed-change event: the accepted query is read from the handle or the element.
16. **Generation.** `generation` counts accepted query changes. It is read-only on the handle and on the element. **API addition**, required by the brief's stale-result evidence (AUTOCOMPLETE-009). Results never write the query.
17. **Host results.** The autocomplete never fetches. A host that fetches tags each request with the current `generation` and discards answers that no longer match. The controller only filters what the host renders.
18. **Uncontrolled query across reconnect.** `preserve` carries `restoredInputValue` when uncontrolled (combobox `preserve`, `combobox/index.ts` element `preserve`).
19. **Input text ownership.** The controller writes `input.value` at attach and on every accepted change, through a write that records its last value. On destroy it restores the value the input had before attach, only while the input still holds the value the controller wrote last.
20. **Input attributes** (RA useAutocomplete.ts 563-575): `aria-controls` = collection id, `aria-autocomplete="list"`, `autocomplete="off"`, `autocorrect="off"`, `spellcheck="false"`, `enterkeyhint="go"`. The collection gets a generated id (`generateId(doc, 'autocomplete')`, controller.ts) when it has none. All are written through `life.attr` and restored on destroy (AUTOCOMPLETE-005(d)).
21. **Actions follow the listbox model.** `actions` defaults to `typeof onAction === 'function'` (`listbox/model.ts` 128). The autocomplete always supplies a forwarder, so it writes `actions = collection.actions ?? typeof collection.onAction === 'function'` explicitly. Without this, Enter on a plain selection list would dispatch an action instead of selecting. Found by AUTOCOMPLETE-008(a).
22. **`ui-action` on the item.** The listbox behaviour reports actions to a callback only (`listbox/index.ts` `performAction` 1069-1082). The element contract is a `ui-action` event on the item with the listbox detail (`elements/listbox.ts` 49-51), so the autocomplete's forwarder emits it the same way.
23. **Locale policy.** `containsFilter(locale)` uses `Intl.Collator` with `usage: 'search', sensitivity: 'base'`, NFC normalisation, and `en-US` when the locale is unsupported. It mirrors `combobox/model.ts` `createFilter` (131-137) without importing it. The caller passes the locale.
24. **Destroy.** Idempotent. The query owner stops first, then the listbox is destroyed, then the input text and the owned attributes are restored. A destroyed handle ignores `update` and `refresh` (AUTOCOMPLETE-012(c)).

## 4. API mapping

| Source member (RA) | Keel | Notes |
| --- | --- | --- |
| `Autocomplete` (Autocomplete.tsx 76-122) | `ui-autocomplete`, `attachAutocomplete` | No root DOM or role. |
| `inputValue` (useAutocompleteState.ts 17, 61-65) | option `inputValue`; handle and element `inputValue` (read) | Controlled. Mode fixed at attach. |
| `defaultInputValue` (useAutocompleteState.ts 31) | option `defaultInputValue`; attribute `default-input-value` | Uncontrolled start; kept across reconnect. |
| `onInputChange` (useAutocompleteState.ts 33) | `ui-input-request` (cancelable) | Refusal reverts the input (decision 14). |
| `filter(textValue, inputValue, node)` (useAutocomplete.ts 92) | option `filter(textValue, inputValue, element)` | Element, not collection node. |
| `disableAutoFocusFirst` (useAutocomplete.ts 100, 151) | option and attribute `disable-auto-focus-first` | Default false. |
| `disableVirtualFocus` (useAutocomplete.ts 108, 152) | option and attribute `disable-virtual-focus` | Default false. |
| collection children and their props (Autocomplete.tsx 44-66) | `[data-ui-part="collection"]`, option `collection` | Selection, actions, disabled keys belong to the listbox. |
| `inputProps.aria-activedescendant` (useAutocomplete.ts 557) | listbox-owned `aria-activedescendant` on the input | Removed when the item is not navigable. |
| `inputProps.aria-controls`, `aria-autocomplete`, `autoComplete`, `autoCorrect`, `spellCheck`, `enterKeyHint` (565-574) | owned attributes on the input (decision 20) | |
| `AutocompleteStateContext`, `FieldInputContext`, `SelectableCollectionContext` (Autocomplete.tsx 40-71) | none | React context, deferred by the brief. |
| `onKeyDown`, `onBlur`, `onFocus`, `onPointerDown` (useAutocomplete.ts 327-546) | input listeners (decisions 8 to 11) | Differences in 9, 10. |
| `onChange` (useAutocomplete.ts 295-323) | `input` listener and Q transitions | Composition in 13. |
| Keyup forwarding (useAutocomplete.ts 456-477) | native | Not needed: the listbox handles keys on the input path. |

## 5. State machine

One flat owner, Q, with states `idle`, `composing` and `destroyed`.

| State | Event | Guard | Next | Effect |
| --- | --- | --- | --- | --- |
| idle | INPUT (not composing) | value differs from accepted | idle | request (`ui-input-request`), then REQUESTED |
| idle | INPUT (not composing) | value equals accepted | idle | ignored |
| idle | INPUT (composing) | none | composing | none |
| idle | COMPOSITION_START | none | composing | none |
| idle | COMPOSITION_END | none | idle | ignored |
| idle | REQUESTED | id matches pending, not cancelled | idle | accepted = proposed, generation + 1, reconcile(value, inputType) |
| idle | REQUESTED | id matches pending, cancelled | idle | revert(accepted) |
| idle | REQUESTED | stale id | idle | ignored |
| idle | SET (controlled `update`) | value differs | idle | accepted = value, generation + 1, reconcile(value, '') |
| idle | REFRESH | none | idle | reconcile(accepted, '') (filter pass only if changed) |
| idle | DESTROY | none | destroyed | none |
| composing | INPUT (composing) | none | composing | ignored |
| composing | INPUT (not composing) or COMPOSITION_END | value differs | idle | request with reason `composition` |
| composing | INPUT or COMPOSITION_END | value equals accepted | idle | none |
| composing | REQUESTED | as in idle | idle | as in idle |
| composing | SET, REFRESH, COMPOSITION_START | none | composing | ignored (text belongs to composition) |
| composing | DESTROY | none | destroyed | none |
| destroyed | any | none | destroyed | ignored |

`reconcile(query, inputType)`: write the input text (not while composing), run the filter pass, `listbox.refresh()`, then highlight per decision 6. Each transition is pure; the effects send `REQUESTED`, `reconcile` and `revert`. A refused request never changes `accepted`.

## 6. Ownership

- Input: `value` (restored on destroy under decision 19); `aria-controls`, `aria-autocomplete`, `autocomplete`, `autocorrect`, `spellcheck`, `enterkeyhint` (restored by `life.attr`); `aria-activedescendant` (listbox-owned, removed on owner change or destroy).
- Collection: `id` when generated (restored); the listbox writes `role`, `aria-multiselectable`, `aria-orientation`, `tabindex`, item `aria-selected`, `aria-disabled`, `aria-labelledby` and `data-ui-state`, `data-ui-focus-visible`, `data-ui-orientation`, `data-ui-layout`, all restored by the listbox.
- Items and sections: `hidden` only where the filter hid them (owned set, restored when shown and on destroy). Host-hidden items are untouched.
- Root: `data-ui-root` (lifetime), `data-ui-ready` (element base).
- Styles: none. Positioning is not part of this family.
- Events: `ui-input-request` (root), `ui-action` (item, decision 22).

## 7. Acceptance matrix

Each case title begins with its requirement ID (`tests/browser/autocomplete.spec.js`). Every case passes in Chromium, Firefox and WebKit (42 cases in each engine). Counts per requirement are the number of distinct cases; variants are parameterised loops only where marked.

| Requirement | Cases | Behaviour proved |
| --- | --- | --- |
| AUTOCOMPLETE-001 | 5 | (a) empty query shows all, one pass per item on attach. (b) three loops (`a`, `ap`, `zz`): one pass per keystroke over every item. (c) no filter runs none. |
| AUTOCOMPLETE-002 | 3 | (a) refused request reverts text, filter and request count. (b) accepted request commits; host update replaces, raising no request. (c) mode switch refused, state unchanged. |
| AUTOCOMPLETE-003 | 3 | (a) sim-ime composition: no filter or request until end, then one reconciliation. (b) trailing input after `compositionend` is a no-op. (c) Enter during composition activates nothing. |
| AUTOCOMPLETE-004 | 3 | (a) default highlights first on typing. (b) `disableAutoFocusFirst` highlights nothing. (c) engine: real typing reports `insertText`, Backspace reports `deleteContentBackward`. |
| AUTOCOMPLETE-005 | 4 | (a) ArrowDown and ArrowUp move the highlight with DOM focus in the input; the target is eligible and inside the collection. (b) actual focus: no active descendant, Tab enters the collection. (c) real pointer press on the input releases the highlight. (d) input relations and source attributes are written and removed on destroy. |
| AUTOCOMPLETE-006 | 3 | (a) removed highlight moves to the next item in order. (b) disabled highlight is cleared (no successor for an inert item). (c) a filter that hides the highlight moves it to the next item. |
| AUTOCOMPLETE-007 | 3 | (a) filter receives the element and text, nested markup collapsed. (b) accented text under the explicit locale, composed text received. (c) right-to-left query received exactly. |
| AUTOCOMPLETE-008 | 3 | (a) Enter selects through the listbox, no action. (b) action mode: one `ui-action` on the item, no selection. (c) Enter with nothing highlighted does nothing. |
| AUTOCOMPLETE-009 | 2 | (a) (host) stale answer discarded by generation; query unchanged. (b) (host) stale answer rendered anyway; query unchanged, rows filtered by the accepted query. |
| AUTOCOMPLETE-010 | 2 | (a) two bindings keep their own query, highlight and visibility. (b) typing in one leaves the other's query and visibility alone. |
| AUTOCOMPLETE-011 | 4 | (a) options set before connect apply at first attach. (b) late collection part makes the element ready. (c) `options = {}` reverts omitted fields, keeps uncontrolled query. (d) controlled options reconcile synchronously with no request. |
| AUTOCOMPLETE-012 | 4 | (a) disconnect and reconnect keep the query, one collection. (b) duplicate attachment refused. (c) obsolete handle inert on a replacement attachment. (d) mid-case fixture replacement. |
| AUTOCOMPLETE-013 | 2 | (a) a nested autocomplete keeps its items and query out of the outer filter. (b) destroy restores only owned `hidden` and keeps the host's hidden item. |
| AUTOCOMPLETE-014 | 1 | Three scenarios run forward then reversed, twice over, on one page; `lateCallbacks` unchanged. |
| **Total** | **42** | |

Simulated evidence is labelled in titles: `(sim-ime)` for dispatched composition events, `(host)` for the test page playing the host's search service. Real evidence: keyboard (`page.keyboard`), pointer presses through `pointerPress`, and engine measurements in 004(c).

## 8. Source differences and evidence gaps

**Differences (recorded decisions):** 9 (left and right release), 10 (blur releases), 13 (composition held), 14 (commit on acceptance), 12 (Ctrl, Alt and Meta pass through), and 16 (`generation` API addition).

**Not implemented, not required by the 14 requirements:**
- **Menu-bound actions (AUTOCOMPLETE-008, menu half): blocked.** `src/behaviours/menu/index.ts` (`attachMenu`) has no virtual-focus owner option, and a grep for `virtualFocus` in the menu behaviour finds nothing. The brief requires a bound menu action. **Proposed export** (for orchestrator decision): `attachMenu(root, options)` accepts `virtualFocus?: { owner: HTMLElement }`, forwarded to the menu's collection as the listbox does (`listbox/index.ts` 885-891). Until it exists the menu half is not covered and the matrix counts only the listbox.
- Escape (RA 351-358): forwarded in the source to the collection; no requirement in the brief. Not handled.
- Touch-specific pointer behaviour (RA 537): no case. Pointer release is covered for mouse only.
- Source's 500 ms delay before a typed-forward highlight (RA 197-199): not implemented; no timers. The highlight changes synchronously.
- Result-count and status announcements: none. RA has none in `useAutocomplete`; combobox announces counts through its own messages. The announcement-state axis of AUTOCOMPLETE-010 is therefore not exercised.
- `empty` state on the collection: inherited from the listbox, not separately tested.
- Real input-method composition: only dispatched events were used (sim-ime). No Chromium, Firefox or WebKit IME was driven.
- Screen reader evidence: none. Assertions are about DOM attributes and focus.

**Observation for the orchestrator (not verified against the listbox family's own cases):** the `ui-listbox` element always supplies `onAction` (`elements/listbox.ts` 49-51), so by the listbox model its `actions` default is true. That may make Enter on an element-level selectable listbox dispatch an action instead of selecting. The autocomplete avoids this by pinning `actions` (decision 21). Worth checking in the listbox contract.
