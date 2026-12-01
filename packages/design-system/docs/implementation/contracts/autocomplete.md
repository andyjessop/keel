# Autocomplete contract

Revision 2 (worker proposal after orchestrator review of f2d997c; for freeze). Family `autocomplete`, tag `ui-autocomplete`, owned part `Autocomplete`. Brief: `docs/component-kit/components/autocomplete.md`. Source: React Aria at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`, cited as `RA:<file> <lines>`. `useAutocomplete.ts` is `packages/react-aria/src/autocomplete/`, `useAutocompleteState.ts` is `packages/react-stately/src/autocomplete/`, `Autocomplete.tsx` is `packages/react-aria-components/src/`, `useSearchField.ts` is `packages/react-aria/src/searchfield/`.

## 1. Identity

- Tag `ui-autocomplete`. Element `src/elements/autocomplete.ts`. Controller `src/behaviours/autocomplete/index.ts` with `types.ts`. Exports: `attachAutocomplete`, `autocompletePartsComplete`, `autocompleteStructure`, `containsFilter`, `AutocompleteStructureError`, and the types.
- Dependency: the listbox behaviour, through its public export `attachListBox`. No shared file changed. No menu change (see §8, blocked).
- Closest integrated family: combobox, for the request-event pattern and the `preserve` of an uncontrolled query. Where combobox differs from source, the source wins (§3).

## 2. Anatomy

```html
<ui-autocomplete>
  <input data-ui-part="input" aria-label="Search fruit">
  <div data-ui-part="collection" aria-label="Fruit">
    <div data-ui-part="item" data-ui-key="apple">Apple</div>
  </div>
</ui-autocomplete>
```

The root has no role and no owned part (RA:Autocomplete.tsx 99-121 renders a provider only). The collection is a ListBox: the listbox behaviour writes its role, selection, tab stop and state tokens. Options are set as a property before or after connection; functions are never attributes.

## 3. Decisions

1. **Composition, not reimplementation.** The collection is `attachListBox(collection, …)` with `virtualFocus: { owner: input }`, unless `disableVirtualFocus`. Selection, actions, typeahead and the successor rule belong to the listbox. The closest family makes the same call.
2. **Owner split.** One flat machine Q owns the query (§5). The listbox owns the collection, and they talk through `refresh`, `highlight`, `activateHighlighted` and `focusedKey`.
3. **No default filter.** Without `filter`, nothing is hidden (RA:useAutocomplete.ts 485-494 returns `true`). The hook passes the current `inputValue` to the filter whatever it is, so `''` reaches the filter too.
4. **Filter mechanism.** Non-matching items get an owned `hidden` attribute. Sections with no visible item are hidden too. Host-hidden items are never matched or restored. The listbox reads `hidden` as "not rendered" (`listbox/index.ts` `isRenderedWithin`, and `collection-model.ts` `recoverFocusedKey` 268-283), so its navigation and successor rules apply. This is the "snapshot, not CSS visibility" requirement.
5. **One pass per accepted change.** A pass runs only when the accepted query, the item keys and texts, or the filter identity changed. A host mutation that only refreshes the element does not re-run the filter.
6. **Highlight after typing.** After an accepted change of input type `insertText`, `insertCompositionText` or `insertFromComposition`, with `disableAutoFocusFirst` false, the first visible item is highlighted (RA:useAutocomplete.ts 298-306). Any other input type containing `insert`, `delete` or `history` releases the highlight (RA 307-313). A host update changes the highlight only through the listbox successor rule.
7. **Non-virtual mode.** Typing never moves DOM focus. RA:useSelectableCollection.ts 546-557 registers the first-item focus listener only when `shouldUseVirtualFocus`, so the source moves no focus either.
8. **Keys (virtual mode).** Down and Up move `next` and `previous`. With nothing highlighted they start from the listbox's first or last item, as the collection does (RA 399-404 dispatches the focus event without a strategy). Page Up and Page Down move by a page. Home and End go to `first` and `last`, except Shift+Home and Shift+End with nothing highlighted (RA 377-379). Enter with a highlight is `preventDefault` plus `activateHighlighted(event)` (RA 442-448). Enter without one is the field's own key. Space and Tab are not handled (RA 359-368).
9. **Left and Right keep the highlight.** **Source detail:** RA 435-441 calls `clearVirtualFocus()`, which removes `aria-activedescendant` but keeps the collection's focused key, so the next Down resumes from it. The listbox projects `aria-activedescendant` from its focused key and exposes no way to keep the key without it, so Keel keeps both. This is a DOM-level difference, recorded for the orchestrator (§8).
10. **Focus leaving and returning keeps the highlight** (RA 498-527). The highlight stays on the blurred input, and returning to it leaves the same item highlighted. Combobox releases on blur (`combobox/index.ts` `blurRule`, 681); this follows the source.
11. **Pointer.** A primary-button, non-touch press on the input releases the highlight and does not move focus (RA 533-546; touch excluded at 537).
12. **Modifiers.** Keydowns with Alt, Ctrl or Meta are ignored, so shortcuts keep their native meaning. RA 347-349 handles Ctrl+A early. **Difference:** the brief asks that selection shortcuts stay native.
13. **Composition filters as it changes.** Every `input` event, including composition input, is a proposal and a filter pass (RA 295-323, where `onChange` fires per change). The first item is highlighted after forward input (decision 6). `compositionend` proposes its text, which makes no request when the text already matches. Keys with `isComposing` are ignored (RA 329-331); Keel also ignores keyCode 229 and `Process`. **Brief conflict:** AUTOCOMPLETE-003 says composition "does not prematurely filter". The coordinator directed source parity, so that brief line is not met; the orchestrator should decide whether to amend the brief.
14. **Controlled query commits on acceptance (difference, settled rule).** `inputValue` present means controlled, fixed for the attachment; an `update` that changes the mode throws `AutocompleteStructureError` and leaves state unchanged. An accepted request commits the query. A refused request (`preventDefault` on `ui-input-request`) reverts the input to the accepted query. **Difference:** RA:useAutocompleteState.ts 61-65 keeps the query in `useControlledState`, where the host echoes the value. Keel's controlled-value rule is commit on acceptance, and the host may overwrite with `update`. Recorded as settled.
15. **Request event.** `ui-input-request` (registered, cancelable, `src/internal/events.ts`). Detail `{value, reason: 'input' | 'escape', inputType, originalEvent?}`. Cancelling refuses. No committed-change event; the query is read from the handle or the element.
16. **Stale results are the host's job.** The component never fetches, never discards a result, and never takes the query from one. A host that fetches numbers its requests itself (for example by counting `ui-input-request`) and discards answers whose number is no longer the latest. The brief's AUTOCOMPLETE-009 text places the stale-snapshot guarantee on the query, which the component provides. No counter is part of the public API (orchestrator review, lesson 3).
17. **Uncontrolled query across reconnect.** `preserve` carries `restoredInputValue` when uncontrolled (combobox pattern).
18. **Input text ownership.** The controller writes `input.value` at attach and on each accepted change. On destroy it restores the value the input had before attach, only if the input still holds the value the controller wrote last.
19. **Input attributes** (RA:useAutocomplete.ts 563-575): `aria-controls` = collection id, `aria-autocomplete="list"`, `autocomplete="off"`, `autocorrect="off"`, `spellcheck="false"`, `enterkeyhint="go"`. A collection without an id gets a generated one (`generateId`), removed on destroy. All are restored on destroy.
20. **Actions pinned explicitly.** `actions = collection.actions ?? typeof collection.onAction === 'function'`. The forwarder is always supplied, so without the pin the listbox model (`listbox/model.ts` 128) would turn actions on for every item. The pin is needed on the virtual-activation path: before it, Enter on a selectable item dispatched an action and selected nothing (test 008(a)). The `ui-listbox` element does not show the problem; a probe there selected on Enter.
21. **`ui-action` on the item.** The listbox behaviour reports actions to a callback (`listbox/index.ts` `performAction`, 1069-1082). The element contract is a `ui-action` event on the item (`elements/listbox.ts` 49-51), so the forwarder emits it on `detail.element`.
22. **Escape clears a non-empty query** (AUTOCOMPLETE-101). Source: `useAutocomplete.ts` 351-358 forwards Escape and does not clear. The clearing is the search field's: `useSearchField.ts` 80-88 clears the value and returns; 121-122 says the search-field shortcut runs after the collection and only when the key is unhandled. Keel's ordering: with a non-empty query Escape is prevented, the query is proposed as empty with reason `escape`, and the highlight is released. With an empty query Escape is left alone, so an enclosing dialog can close.
23. **Locale policy.** `containsFilter(locale)` uses `Intl.Collator` with `usage: 'search', sensitivity: 'base'`, NFC normalisation, and `en-US` when the locale is unsupported (mirrors `combobox/model.ts` `createFilter`, 131-137, without importing it).
24. **Destroy.** Idempotent. The query owner stops first, then the listbox is destroyed, then the input text and owned attributes are restored. A destroyed handle ignores `update` and `refresh`.
25. **Announcements: not implemented, the source does not announce.** `useAutocomplete.ts` contains no announcement call; the three matches for "announce" are comments (lines 236, 297, 437). The listbox's own no-results announcement is the listbox family's and is not exercised here. No status part is added.

## 4. API mapping

| Source member (RA) | Keel | Notes |
| --- | --- | --- |
| `Autocomplete` (Autocomplete.tsx 76-122) | `ui-autocomplete`, `attachAutocomplete` | No root DOM or role. |
| `inputValue` (useAutocompleteState.ts 17, 61-65) | option `inputValue`; handle and element `inputValue` (read) | Controlled. Mode fixed at attach. |
| `defaultInputValue` (useAutocompleteState.ts 31) | option `defaultInputValue`; attribute `default-input-value` | Uncontrolled start; kept across reconnect. |
| `onInputChange` (useAutocompleteState.ts 33) | `ui-input-request` (cancelable) | Refusal reverts (decision 14). |
| `filter(textValue, inputValue, node)` (useAutocomplete.ts 92) | option `filter(textValue, inputValue, element)` | Element, not collection node. |
| `disableAutoFocusFirst` (useAutocomplete.ts 100, 151) | option and attribute `disable-auto-focus-first` | Default false. |
| `disableVirtualFocus` (useAutocomplete.ts 108, 152) | option and attribute `disable-virtual-focus` | Default false. |
| collection children and props (Autocomplete.tsx 44-66) | `[data-ui-part="collection"]`, option `collection` | Selection, actions and disabled keys belong to the listbox. |
| `inputProps.aria-activedescendant` (useAutocomplete.ts 557) | listbox-owned on the input | Removed when the item is not navigable. |
| `inputProps` aria and form attributes (565-574) | owned attributes on the input (decision 19) | |
| `onKeyDown` (327-454), `onBlur`/`onFocus` (498-527), `onPointerDown` (533-546) | input listeners (decisions 8 to 11) | Escape: decision 22. |
| `onChange` (295-323) | `input` listener and Q transitions | Decision 13. |
| Keyup forwarding (456-477) | native | The listbox handles keys on the virtual path. |

## 5. State machine

One flat owner, Q, with states `idle` and `destroyed`.

| State | Event | Guard | Next | Effect |
| --- | --- | --- | --- | --- |
| idle | INPUT (any `input` event, including composition) | value differs from accepted | idle | request, then REQUESTED |
| idle | INPUT | value equals accepted | idle | ignored |
| idle | COMPOSITION_END | value differs | idle | request with `inputType` `insertCompositionText` |
| idle | COMPOSITION_END | value equals accepted | idle | ignored |
| idle | CLEAR (Escape, non-empty query) | value differs | idle | request with reason `escape`, release highlight on accept |
| idle | REQUESTED | id matches, not cancelled | idle | accepted = proposed; reconcile |
| idle | REQUESTED | id matches, cancelled | idle | revert input to accepted |
| idle | REQUESTED | stale id | idle | ignored |
| idle | SET (controlled `update`) | value differs | idle | accepted = value; reconcile |
| idle | REFRESH | none | idle | reconcile accepted, no highlight change unless filter changed |
| idle | DESTROY | none | destroyed | none |

Reconcile: write the input text, run the filter pass, `listbox.refresh()`, then highlight per decision 6 (or release for an escape). Transitions are pure; effects send `REQUESTED`, `reconcile` and `revert`.

## 6. Ownership

- Input: `value` (restored on destroy, decision 18); `aria-controls`, `aria-autocomplete`, `autocomplete`, `autocorrect`, `spellcheck`, `enterkeyhint` (restored); `aria-activedescendant` (listbox-owned).
- Collection: `id` when generated (restored); the listbox writes role, `aria-multiselectable`, `aria-orientation`, `tabindex`, item `aria-selected`, `aria-disabled`, `aria-labelledby`, `data-ui-state`, `data-ui-focus-visible`, `data-ui-orientation`, `data-ui-layout`, all restored by the listbox.
- Items and sections: `hidden` only where the filter hid them. Host-hidden items are untouched.
- Root: `data-ui-root` (lifetime), `data-ui-ready` (element base). Styles: none.
- Events: `ui-input-request` (root), `ui-action` (item).

## 7. Acceptance matrix

Each case title starts with its requirement ID in `tests/browser/autocomplete.spec.js`. Every case passes in Chromium, Firefox and WebKit: 48 cases per engine.

| Requirement | Cases | Behaviour proved |
| --- | --- | --- |
| AUTOCOMPLETE-001 | 5 | (a) empty query shows all, one pass per item on attach. (b) loop over `a`, `ap`, `zz`: one pass per keystroke over every item. (c) no filter runs none. |
| AUTOCOMPLETE-002 | 3 | (a) refused request reverts text, filter and count. (b) accepted request commits; host update replaces, no request. (c) mode switch refused, state unchanged. |
| AUTOCOMPLETE-003 | 4 | (a) (sim-ime) composition input proposed and filtered as it changes, first item highlighted. (b) compositionend repeating accepted text makes no request. (b2) compositionend with unreported text is one proposal. (c) Enter during composition activates nothing. |
| AUTOCOMPLETE-004 | 3 | (a) default highlights first on typing. (b) `disableAutoFocusFirst` highlights nothing. (c) engine: real typing reports `insertText`, Backspace reports `deleteContentBackward`. |
| AUTOCOMPLETE-005 | 6 | (a) ArrowDown and ArrowUp, DOM focus stays in the input, target eligible. (b) actual focus: no active descendant, Tab enters the collection. (c) real pointer press releases the highlight. (d) relations and source attributes written, removed on destroy. (e) focus leaving and returning keeps the highlight. (f) Left and Right move the caret, highlight kept. |
| AUTOCOMPLETE-006 | 3 | (a) removed highlight moves to the next item in order. (b) disabled highlight is cleared (no successor for an inert item). (c) a filter that hides the highlight moves it to the next item. |
| AUTOCOMPLETE-007 | 3 | (a) filter receives element and text, nested markup collapsed. (b) accented text under the explicit locale, composed text received. (c) right-to-left query received exactly. |
| AUTOCOMPLETE-008 | 3 | (a) Enter selects through the listbox, no action. (b) action mode: one `ui-action` on the item, no selection. (c) Enter with nothing highlighted does nothing. |
| AUTOCOMPLETE-009 | 2 | (a) (host) stale answer discarded by the host's request tag; query unchanged. (b) (host) stale answer rendered anyway; query unchanged, rows filtered by it. |
| AUTOCOMPLETE-010 | 2 | (a) two bindings keep their own query, highlight and visibility. (b) typing in the second leaves the first's query, highlight and visibility alone. |
| AUTOCOMPLETE-011 | 4 | (a) options before connect. (b) late collection part. (c) `options = {}` reverts omitted fields, keeps the uncontrolled query. (d) controlled options reconcile synchronously, no request. |
| AUTOCOMPLETE-012 | 4 | (a) disconnect and reconnect. (b) duplicate attachment refused. (c) obsolete handle inert. (d) mid-case fixture replacement. |
| AUTOCOMPLETE-013 | 2 | (a) nested autocomplete kept out of the outer filter. (b) destroy restores only owned `hidden`. |
| AUTOCOMPLETE-014 | 1 | Three scenarios, forward then reversed, twice; `lateCallbacks` unchanged. |
| AUTOCOMPLETE-101 | 3 | (a) Escape clears a non-empty query, releases the highlight, reports reason `escape`. (b) Escape with an empty query makes no request and is not defaulted. (c) refused Escape keeps the controlled query. |
| **Total** | **48** | |

Simulated evidence is labelled in titles: `(sim-ime)` for dispatched composition events, `(host)` for the test page playing the host's search service.

## 8. Differences, gaps and blockers

**Recorded differences:** decision 9 (DOM-level: Keel keeps `aria-activedescendant` on Left and Right, where the source clears it), decision 12 (modifiers), decision 13 (AUTOCOMPLETE-003 wording conflicts with source parity), decision 14 (controlled commit on acceptance, a settled rule).

**Blocked: menu-bound actions (AUTOCOMPLETE-008, menu half).** Not implemented. The menu behaviour is an overlay: `attachMenu` requires a trigger and an `attachPopover` popup (`src/behaviours/menu/index.ts` 124 and 277, 1232), moves focus by `target.focus()`, and exposes no highlight or activation methods on `MenuHandle` (`menu/options.ts` 120-128). An additive `virtualFocus` option would be unused without those methods and an inline, always-open mode. Options for the orchestrator: (a) drop the menu half of 008 and keep the listbox; (b) commission an inline menu mode, a larger change to the menu family.

**Not implemented:** Escape beyond decision 22; touch pointer behaviour; the 500 ms typed-forward highlight delay (RA 197-199); announcements (decision 25); the `empty` state beyond the listbox's own; real input-method composition (only dispatched events); screen readers.

**Observation (settled by probe):** a `ui-listbox` element selects on Enter (probe, Chromium); the element is not defective. Decision 20 explains why the autocomplete still pins `actions`.
