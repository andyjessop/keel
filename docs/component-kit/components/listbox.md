# ListBox implementation contract

Family ID: `listbox`. Browser file: `listbox.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

One collection/selection owner coordinates stable item keys, active navigation and typeahead. The host supplies items and markup; a renderer may supply mounted subsets.

Enhance a named light-DOM listbox with options/sections. Independent interactive descendants are outside option semantics; use GridList for that capability.

**Parts owned by this assignment:** `ListBox`, `ListBoxItem`, `ListBoxSection`, `ListBoxLoadMoreItem`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-root role="listbox" aria-label="Animals">
  <div id="animal-cat" data-ui-part="item" data-ui-key="cat" role="option">Cat</div>
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Selection | none/single/multiple where the source allows the configuration; controlled/default selectedKeys and all sentinel, disallowEmptySelection, toggle/replace. |
| Navigation | stack/grid layout, horizontal/vertical orientation, hover focus, wrapping, press-up selection and escape behaviour. |
| Items | Stable key/textValue, sections, disabled keys/behaviour, item actions and native link properties. |
| Loading | Load-more sentinel with scrollOffset and isLoading; host onLoadMore owns data acquisition. |
| Drag/drop | Use shared drag session, transfer and drop-target contracts; no React drag hooks in the runtime. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `ListBoxLoadMoreItemProps` | `scrollOffset` | `1` |
| `ListBoxProps` | `selectionBehavior` | `'toggle'` |
| `ListBoxProps` | `layout` | `'stack'` |
| `ListBoxProps` | `orientation` | `'vertical'` |
| `ListBoxProps` | `escapeKeyBehavior` | `'clearSelection'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Selection, actual/virtual focus, hover and action are distinct. Space and Enter follow selection/action policy rather than one universal click handler.
- Maintain one valid Tab entry for roving focus, or an existing input owner for virtual focus. Remove dangling active descendants immediately.
- Typeahead uses textValue and locale-aware comparison; ignore composition and shortcuts owned by another part.
- Selection all is a policy across unloaded items, not a snapshot of mounted nodes.
- Observe sentinel visibility without recursively invoking another load while the same load is pending.
- Require structurally valid options; reject or diagnose independent interactive controls instead of silently giving them unusable semantics.

## Public state projections

Root empty; item selected, disabled, pressed and highlighted on the correct subject. Layout/orientation are finite structural attributes. Loading/result belong to the loader, and DnD extensions come from the global registry.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| unfocused | FOCUS_ENTER | eligible entry | focused | Set active item under roving/virtual strategy. |
| focused | NAVIGATE_OR_TYPEAHEAD | eligible target | focused | Move active target independently of selection unless policy says otherwise. |
| focused | SELECT_OR_ACTION | enabled and accepted | focused | Commit selected keys or emit one action. |
| focused | COLLECTION_UPDATE | latest complete snapshot | focused or unfocused | Recover active key; retain off-page selection. |
| any attached | DISCONNECT | always | detached | Release typeahead, drag and load bindings. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **LISTBOX-001** — none/single/multiple and toggle/replace modes cover empty, one and several selected keys plus all.
- **LISTBOX-002** — Controlled acceptance/refusal preserves selected keys and permits focus movement independently.
- **LISTBOX-003** — Arrow, Home/End, typeahead, wrap/stop, both orientations, RTL and grid navigation reach only eligible options.
- **LISTBOX-004** — Rich option textValue, repeated-character cycling and IME/shortcut suppression use the agreed typeahead contract.
- **LISTBOX-005** — Pointer-down/up cancellation, touch scrolling and select-on-press-up do not commit unintended selection.
- **LISTBOX-006** — Link modifiers, Enter actions and Space selection behave independently under toggle/replace modes.
- **LISTBOX-007** — Disabled all/selection policy does not accidentally reactivate an unavailable action.
- **LISTBOX-008** — Sections, empty state and load-more sentinels are named and are not selectable options.
- **LISTBOX-009** — Load-more visibility calls the loader once while pending; failure/retry and late completion preserve current items.
- **LISTBOX-010** — Removing/disable/filtering the active item repairs tabindex/aria-activedescendant and focus.
- **LISTBOX-011** — Selection across filtered, unloaded and virtualised items retains stable key meaning.
- **LISTBOX-012** — Unsupported interactive descendants are diagnosed; nested component roots do not enter the parent item query.
- **LISTBOX-013** — Pointer and keyboard drag/reorder integration implements the shared accepted/refused operation contract.
- **LISTBOX-014** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **LISTBOX-015** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **LISTBOX-016** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **LISTBOX-017** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K05`, `K06`, `K07`, `K08`, `K09`, `K17`, `K18`, `K19`, `K22`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `ListBox`, `ListBoxContext`, `ListBoxItem`, `ListBoxItemProps`, `ListBoxItemRenderProps`, `ListBoxLoadMoreItem`, `ListBoxLoadMoreItemProps`, `ListBoxProps`, `ListBoxRenderProps`, `ListBoxSection`, `ListBoxSectionProps`, `ListStateContext`.

- [ListBox.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ListBox.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
