# ComboBox implementation contract

Family ID: `combobox`. Browser file: `combobox.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

One family controller coordinates independently owned query text, committed selected value, active option and observed popup visibility. The host or shared loader owns fetching and collection rendering.

Enhance light DOM through ui-combobox and the canonical attachment controller. Own no independent React state. Bind existing field, listbox and popup capabilities.

**Parts owned by this assignment:** `ComboBox`, `ComboBoxValue`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<ui-combobox>
  <label for="query">Country</label>
  <input id="query" data-ui-part="input">
  <button type="button" data-ui-part="trigger">Options</button>
  <div id="options" data-ui-part="popup" popover="auto" aria-label="Countries"></div>
  <div data-ui-part="status" role="status"></div>
</ui-combobox>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Value | selectionMode single or multiple; value/defaultValue is a key or null in single mode and an array of keys in multiple mode. Keep numeric keys distinct from string keys. |
| Query | inputValue/defaultInputValue and ui-input-request are independent from ui-value-request. |
| Items/filter | Controlled items are host-filtered. An uncontrolled collection can use locale-sensitive contains filtering or an explicit filter; preserve sections and textValue. |
| Trigger | menuTrigger input, focus or manual; wrap behaviour, empty-collection allowance and custom-value mode are explicit options. |
| Forms | formValue key or text; custom-value mode submits text. Support name, form, requiredness, validation behaviour, invalid state, disabled and readonly. |
| Open state | Pinned ComboBox deliberately lacks controlled isOpen/defaultOpen. Report actual openness and trigger reason; do not infer a controlled-open API from the notification. |
| Legacy API | Deprecated selectedKey aliases are source inventory items. Map their capabilities to the modern Keel value contract rather than publishing duplicate competing value owners. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `ComboBoxProps` | `formValue` | `'key'` |
| `ComboBoxProps` | `selectionMode` | `'single'` |
| `ComboBoxProps` | `menuTrigger` | `'input'` |
| `ComboBoxProps` | `validationBehavior` | `'native'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Keep DOM focus in the input while navigating options through aria-activedescendant. Set the appropriate combobox, listbox, expanded and controls relationships.
- Arrow navigation skips unavailable options; Home/End and editing shortcuts remain native when they belong to the input. Enter only consumes form submission when committing an active option or an explicitly defined custom value.
- Tab closes without inventing selection. Escape dismisses without clearing committed selection. Resolve blur after pointer selection without cancelling native touch scrolling.
- Single and multiple selection coordinate labels, value display and removal controls. Selected keys temporarily absent from filtered results retain their committed values and known labels.
- Use the shared field validation/form contract. Disabled excludes successful form data; readonly allows inspection without value mutation. Reset restores uncontrolled defaults and requests controlled reset.
- Keep loading, empty results, errors and stale displayed results independent of whether the popup is open.

## Public state projections

Root: disabled, readonly, invalid, empty and actual open. Active option: highlighted; committed options: selected. Loader: activity loading and result, with stale when retained results belong to a previous query. Requiredness remains native/ARIA semantics.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| closed | INPUT_OR_TRIGGER | mode permits opening and enabled | opening | Request query if needed; request native show and reconcile options. |
| opening | NATIVE_OPEN | actual visibility observed | open | Publish actual open; establish valid active-descendant semantics. |
| open | NAVIGATE | eligible target exists | open | Set active key; preserve input DOM focus. |
| open | SELECT_REQUEST | value request accepted | open or closing | Commit under selection-mode close policy; request display-query update separately; request native hide when closing. |
| open or opening | ESCAPE | this owner handles dismissal | closing | Request native hide; preserve committed value. |
| open or opening or closing | NATIVE_CLOSED | actual dismissal observed | closed | Clear active descendant; preserve committed value. |
| any attached | RESULTS | generation matches accepted query | same | Reconcile keys and labels; never replace host value implicitly. |
| any attached | DISCONNECT | always | detached | Release popup/input resources; invalidate delayed blur and load observations. |

A native show failure or cancellation returns the pending request to a non-open state. Observations may be sampled immediately after a successful native command and reconciled again on native events; a request alone never establishes actual visibility. Opening/closing intent and suppression are private interaction phases, while the public open token is derived from the native owner.

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **COMBOBOX-001** — Single null/value/default and multiple empty/nonempty values initialise and reset correctly with distinct numeric and string keys.
- **COMBOBOX-002** — Independently controlled query/value acceptance and refusal cover all four ownership combinations without optimistic selection.
- **COMBOBOX-003** — Input, focus and manual trigger modes open only on the defined events; notifications never masquerade as controlled-open ownership.
- **COMBOBOX-004** — Composition, dead keys, repeated keys and editing shortcuts preserve text editing; Enter without an active option preserves the defined form-submit behaviour.
- **COMBOBOX-005** — Keyboard, mouse and touch selection emit one value request and the independently expected query request.
- **COMBOBOX-006** — Pointer-down, blur, acceptance/refusal and popup dismissal are exercised in both relevant orders.
- **COMBOBOX-007** — Custom-value on/off and formValue key/text submit the intended value; custom-value mode always submits text.
- **COMBOBOX-008** — Single/multiple required validation, disabled, readonly, aria/native validation and form reset retain their separate semantics.
- **COMBOBOX-009** — Filtering, sections, rich labels, empty results and disabled options preserve valid active descendants and announcements.
- **COMBOBOX-010** — Late labels, removed selected options and selection outside loaded results retain committed keys without submitting visible labels by mistake.
- **COMBOBOX-011** — Out-of-order responses, cancelled loads, failed loads and stale retained options cannot commit against a superseded query.
- **COMBOBOX-012** — Multiple-value removal handles first/last/only selected values, refusal and input-focus recovery without closing unexpectedly.
- **COMBOBOX-013** — Escape, Tab and outside dismissal have distinct focus/selection outcomes, including within a modal.
- **COMBOBOX-014** — Native popup dismissal followed by an old options snapshot does not reopen the component accidentally.
- **COMBOBOX-015** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **COMBOBOX-016** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **COMBOBOX-017** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **COMBOBOX-018** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: `listbox`, `popover`, `form`.
Shared capabilities: `K04`, `K05`, `K06`, `K07`, `K08`, `K09`, `K11`, `K12`, `K13`, `K14`, `K17`, `K18`, `K19`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `ComboBox`, `ComboBoxContext`, `ComboBoxProps`, `ComboBoxRenderProps`, `ComboBoxStateContext`, `ComboBoxValue`, `ComboBoxValueContext`, `ComboBoxValueProps`, `ComboBoxValueRenderProps`.

- [ComboBox.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ComboBox.tsx)
- [react-stately/src/combobox/useComboBoxState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/combobox/useComboBoxState.ts)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
