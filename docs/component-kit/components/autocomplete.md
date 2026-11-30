# Autocomplete implementation contract

Family ID: `autocomplete`. Browser file: `autocomplete.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The query owner and an existing collection owner coordinate filtering and active-item navigation. The collection retains its own selection or action authority.

Provide a framework-independent binding. A wrapper may provide attachment lifecycle, but must not add a role or duplicate the collection controller simply because the React provider has a component name.

**Parts owned by this assignment:** `Autocomplete`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<input data-ui-part="input" aria-label="Search actions">
<div data-ui-part="collection" role="listbox" aria-label="Actions"></div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Query | inputValue / defaultInputValue; a controlled query requests a change without committing a rejected value. |
| Filtering | filter(textValue, inputValue, node), with an explicit locale policy; filtering updates the collection snapshot, not just CSS visibility. |
| Focus | disableAutoFocusFirst and disableVirtualFocus; default virtual focus keeps typing focus in the input. |
| Collection | Use the collection's action/selection API. Do not invent a selected value on the autocomplete binding. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `AutocompleteProps` | `disableAutoFocusFirst` | `false` |
| `AutocompleteProps` | `disableVirtualFocus` | `false` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Support filtering independently of ComboBox selection. Bind search inputs to menus or listboxes through the shared collection interface without importing a component implementation into that interface.
- Update the active descendant atomically with the accepted collection. Never leave an ID reference to a detached, hidden or disabled item.
- Preserve native text editing, selection shortcuts and composition. The input owner decides which navigation events may be delegated to the collection.
- Switching between virtual and actual focus is an explicit reconciliation, including removal of stale tabindex and aria-activedescendant writes.

## Public state projections

Project empty on the result owner and highlighted on its active item. Query loading/result belong to the loader, not an invented Autocomplete root state. The provider itself has no mandatory root selector.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| detached | CONNECT | complete input and collection bindings | ready | Acquire bindings and reconcile accepted query. |
| ready | QUERY_REQUEST | query accepted | ready | Filter once; reconcile active key without moving text focus. |
| ready | COLLECTION_CHANGE | latest generation | ready | Replace results; remove stale active ID. |
| ready | FOCUS_MODE_CHANGE | new policy valid | ready | Reconcile real/virtual focus and owned attributes. |
| ready | DISCONNECT | always | detached | Release bindings and invalidate pending filtering work. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **AUTOCOMPLETE-001** — An empty initial query exposes the configured initial collection, and a nonempty query applies the filter exactly once per accepted update.
- **AUTOCOMPLETE-002** — Controlled query acceptance and refusal leave query text, collection and emitted request counts consistent.
- **AUTOCOMPLETE-003** — Input composition does not prematurely filter/select; composition completion produces the agreed single reconciliation.
- **AUTOCOMPLETE-004** — Default first-item focus and disableAutoFocusFirst produce different, explicitly asserted active keys.
- **AUTOCOMPLETE-005** — Virtual navigation keeps DOM focus on the input and references an existing eligible item; actual-focus mode provides a usable Tab route.
- **AUTOCOMPLETE-006** — Removing, disabling or filtering out the active item removes its stale aria-activedescendant and chooses the documented successor.
- **AUTOCOMPLETE-007** — Custom filtering receives the actual item/node and textValue, including rich content, accented text and RTL input.
- **AUTOCOMPLETE-008** — A bound menu action and bound listbox selection retain their own semantics; neither receives duplicate activation.
- **AUTOCOMPLETE-009** — Out-of-order asynchronous host result snapshots cannot overwrite a newer accepted query; retain the ownership/generation evidence.
- **AUTOCOMPLETE-010** — Two independent bindings do not share query, active item, timer or announcement state.
- **AUTOCOMPLETE-011** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **AUTOCOMPLETE-012** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **AUTOCOMPLETE-013** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **AUTOCOMPLETE-014** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K05`, `K06`, `K07`, `K08`, `K18`, `K19`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Autocomplete`, `AutocompleteContext`, `AutocompleteProps`, `AutocompleteStateContext`, `FieldInputContext`, `SelectableCollectionContext`, `SelectableCollectionContextValue`.

- [Autocomplete.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Autocomplete.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
