# TagGroup implementation contract

Family ID: `tag-group`. Browser file: `tag-group.spec.js`. Implementation level: **2 or 4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The host owns the tag collection. The controller owns navigation/selection and emits removal requests. Actual DOM removal follows accepted host changes.

Static tags remain ordinary content. The interactive family coordinates a named tag list with native links/actions and explicit remove buttons.

**Parts owned by this assignment:** `TagGroup`, `TagList`, `Tag`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-root aria-labelledby="tags-label">
  <span id="tags-label">Recipients</span>
  <div data-ui-part="list">
    <span data-ui-part="item" data-ui-key="alice">Alice <button type="button" data-ui-part="remove" aria-label="Remove Alice">Remove</button></span>
  </div>
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Selection | Shared controlled/default selected keys and selection modes, separate from keyboard focus. |
| Removal | A removal request carries a set of stable keys. The host accepts/rejects and updates the collection. |
| Items | Key/textValue, disabled, actions/links, optional remove part and allowsRemoving capability. |
| Empty | TagList empty content and group labels/descriptions remain semantic parts. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `TagGroupProps` | `selectionBehavior` | `'toggle'` |
| `TagGroupProps` | `escapeKeyBehavior` | `'clearSelection'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Keyboard Backspace/Delete and an explicit remove button use the same removal request contract.
- Refused removal preserves item DOM, value and valid focus. Accepted delayed removal uses a pending focus-recovery target by key, not an obsolete node reference.
- Deleting several selected tags requests the intended set once. Keep selection and focus policy after removal explicit.
- Link and remove activation must not both fire from one event. Disabled item/removal semantics are distinct from whole-group disabling.
- Tags do not automatically become submitted form controls; a surrounding field defines its serialisation.

## Public state projections

Selected/disabled/highlighted on items; empty on the tag list. Allows-removing is capability metadata, not a result state.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| ready | NAVIGATE_OR_SELECT | eligible target | ready | Move focus or request selected keys. |
| ready | REMOVE_REQUEST | removal allowed and accepted | awaiting-collection | Emit keys; retain valid current DOM until host update. |
| awaiting-collection | ITEMS_UPDATE | corresponding accepted update | ready | Recover focus to surviving neighbour/input/owner. |
| awaiting-collection | REFUSAL_OR_SUPERSEDED | current request | ready | Preserve accepted collection; clear pending focus intent. |
| any attached | DISCONNECT | always | detached | Release navigation and invalidate pending recovery. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **TAG-GROUP-001** — Static tags do not acquire unnecessary interaction; enhanced groups expose correct names and item semantics.
- **TAG-GROUP-002** — First, middle, last and only-tag removal recover focus to the documented surviving target.
- **TAG-GROUP-003** — Multiple selected-tag removal emits one set request and repairs selection after host acceptance.
- **TAG-GROUP-004** — Refused and delayed removal preserve usable focus without optimistically deleting host nodes.
- **TAG-GROUP-005** — Keyboard Delete/Backspace and remove buttons produce equivalent single requests.
- **TAG-GROUP-006** — Link activation and remove buttons remain independent, including modified click.
- **TAG-GROUP-007** — Disabled tags and non-removable tags suppress only the correct operations.
- **TAG-GROUP-008** — Dynamic reorder/removal while a request is pending uses stable keys rather than stale node references.
- **TAG-GROUP-009** — Empty list content/announcements do not become a selectable tag or create duplicate live messages.
- **TAG-GROUP-010** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **TAG-GROUP-011** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **TAG-GROUP-012** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **TAG-GROUP-013** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K01`, `K04`, `K05`, `K06`, `K07`, `K08`, `K09`, `K17`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Tag`, `TagGroup`, `TagGroupContext`, `TagGroupProps`, `TagList`, `TagListContext`, `TagListProps`, `TagListRenderProps`, `TagProps`, `TagRenderProps`.

- [TagGroup.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TagGroup.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
