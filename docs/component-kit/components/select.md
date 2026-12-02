# Select implementation contract

Family ID: `select`. Browser file: `select.spec.js`. Implementation level: **1 or 4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The selection owner accepts single/multiple values; the overlay owner reports actual visibility; the host owns item data and rendered labels.

Retain a native select variant. The rich variant coordinates native button, named popup/listbox and one form representation through a canonical light-DOM controller.

**Parts owned by this assignment:** `Select`, `SelectValue`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-root>
  <label id="choice-label">Animal</label>
  <button type="button" data-ui-part="trigger" aria-labelledby="choice-label"><span data-ui-part="value"></span></button>
  <div id="choices" data-ui-part="popup" popover="auto" aria-label="Animals"></div>
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Value | value/defaultValue with selectionMode single default; Key\|null single and key arrays multiple. Controlled requests preserve committed values until accepted. |
| Close policy | shouldCloseOnSelect defaults true for single and false for multiple. |
| Items | Static/dynamic collections, sections, disabled keys, empty-collection allowance, placeholder and stable textValue. |
| Forms | name, form, autoComplete, required, disabled, invalid, validate and validationBehavior. One explicit form representation preserves key types through serialisation. |
| Open | Requested controlled/default opening is distinct from observed native visibility; record this Keel adaptation of upstream controlled open. |
| Compatibility | Deprecated selectedKey/defaultSelectedKey/onSelectionChange aliases are mapped in the source ledger; do not introduce competing owners. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `SelectProps` | `placeholder` | `'Select an item' (localized)` |
| `SelectProps` | `selectionMode` | `'single'` |
| `SelectProps` | `validationBehavior` | `'native'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Trigger label/value display and popup name are associated correctly. Placeholder is a presentation of an empty value, not a selectable item.
- Opening chooses the selected or appropriate eligible option. Closing restores focus according to input reason rather than unconditionally.
- Closed-state typeahead, keyboard opening, option navigation and pointer selection share stable text/value identity.
- Multiple selection keeps the popup open by default and renders all accepted values without collapsing an array to the first key.
- Unknown or temporarily unloaded selected values preserve accepted identity and use the documented unresolved-label policy.
- Native form submission/reset, autocomplete and required validation are observable browser contracts, not merely attribute snapshots.

## Public state projections

Root actual open, disabled, invalid and value empty. Selected belongs to options; highlighted is the navigation target. Placeholder metadata belongs to the value part. Required uses semantic attributes.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| closed | OPEN_REQUEST | enabled and accepted | opening | Request native show and retain intended eligible option. |
| opening | NATIVE_OPEN | actual visibility observed | open | Publish actual open and focus the eligible option. |
| open | SELECTION_REQUEST | enabled item and host accepted | open or closing | Commit value; request native hide only when selection-mode close policy requires it. |
| open or opening or closing | NATIVE_DISMISS | actual close observed | closed | Clear transient navigation; restore eligible focus. |
| any attached | FORM_RESET | owner policy | same | Restore default or emit controlled reset request. |
| any attached | DISCONNECT | always | detached | Release overlay/field/list bindings. |

A native show failure or cancellation returns the pending request to a non-open state. Observations may be sampled immediately after a successful native command and reconciled again on native events; a request alone never establishes actual visibility. Opening/closing intent and suppression are private interaction phases, while the public open token is derived from the native owner.

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **SELECT-001** — Native and rich variants explicitly declare their capability subset; rich single and multiple modes meet the full adopted contract.
- **SELECT-002** — Single null/value and multiple empty/nonempty/default values initialise and reset correctly.
- **SELECT-003** — Controlled acceptance/refusal leaves committed values and displayed labels consistent.
- **SELECT-004** — Single closes and multiple remains open under default policy; explicit overrides work in both modes.
- **SELECT-005** — Keyboard opening, closed typeahead, item navigation and pointer/touch selection emit one request.
- **SELECT-006** — Placeholder, sections, disabled items, empty collections and unknown/unloaded selections preserve valid naming and IDs.
- **SELECT-007** — FormData serialises keys exactly once; key text differs from label and numeric/string keys remain distinct.
- **SELECT-008** — Required/native/ARIA validation, explicit invalid state, disabled fields, external form association and reset work in both modes.
- **SELECT-009** — Outside pointer, Escape, Tab and selection closure restore or preserve focus according to ownership.
- **SELECT-010** — Native dismissal cannot be undone by a stale requested-open snapshot.
- **SELECT-011** — Multiple-value display and host updates retain stable order and no duplicate keys.
- **SELECT-012** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **SELECT-013** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **SELECT-014** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **SELECT-015** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: `listbox`, `popover`, `form`.
Shared capabilities: `K01`, `K04`, `K05`, `K06`, `K07`, `K08`, `K09`, `K12`, `K13`, `K14`, `K19`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Select`, `SelectContext`, `SelectProps`, `SelectRenderProps`, `SelectStateContext`, `SelectValue`, `SelectValueContext`, `SelectValueProps`, `SelectValueRenderProps`.

- [Select.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Select.tsx)
- [react-stately/src/select/useSelectState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/select/useSelectState.ts)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
