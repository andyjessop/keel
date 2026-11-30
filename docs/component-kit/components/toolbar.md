# Toolbar implementation contract

Family ID: `toolbar`. Browser file: `toolbar.spec.js`. Implementation level: **2 or 4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The toolbar owns group navigation only. Child controls own their values, press interactions and editing lifecycles.

A visual group may stay native composition. The enhanced toolbar provides named toolbar semantics and one coordinated entry/exit route around existing controls.

**Parts owned by this assignment:** `Toolbar`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-root role="toolbar" aria-label="Text formatting">
  <button type="button">Bold</button>
  <button type="button">Italic</button>
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Orientation | Horizontal default or vertical; finite orientation attribute and corresponding keys. |
| Children | Native/enhanced buttons, toggle groups and compatible input controls; nested boundaries have explicit registration. |
| Availability | Disabled and removed controls are reconciled without giving the parent command-state ownership. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `ToolbarProps` | `orientation` | `'horizontal'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Use one coherent Tab entry/exit and orientation-aware navigation. RTL reverses logical horizontal traversal.
- Do not consume a child input's arrow key when its own editing contract owns that key.
- Nested toggle groups expose their agreed navigation boundary rather than contributing every internal control twice.
- Dynamic insertion/removal preserves focused identity or moves to an eligible neighbour; never focus a removed control.
- Naming distinguishes multiple toolbars.

## Public state projections

Orientation is structural. Child pressed/selected/checked state remains on its child owner; the toolbar does not aggregate it into a root selection.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| unfocused | FOCUS_ENTER | eligible child | focused | Set entry target under child-boundary policy. |
| focused | NAVIGATE | key owned by toolbar | focused | Move to eligible neighbour. |
| focused | CHILDREN_CHANGE | complete snapshot | focused or unfocused | Recover focus without changing child values. |
| any attached | DISCONNECT | always | detached | Restore owned tabindex and release child bindings. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **TOOLBAR-001** — Horizontal/vertical and LTR/RTL arrow navigation uses the correct eligible order.
- **TOOLBAR-002** — Tab/Shift+Tab enter and leave once through the documented route.
- **TOOLBAR-003** — Disabled, hidden and removed controls are skipped or handled under their explicit focus policy.
- **TOOLBAR-004** — Nested toggle groups are one coherent registered boundary and preserve their own selection behaviour.
- **TOOLBAR-005** — Text inputs retain caret/editing keys while toolbar-owned navigation remains available.
- **TOOLBAR-006** — Removing the focused child recovers focus to a valid neighbour without changing control values.
- **TOOLBAR-007** — Several toolbars have distinct accessible names and no cross-instance navigation.
- **TOOLBAR-008** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **TOOLBAR-009** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **TOOLBAR-010** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **TOOLBAR-011** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K05`, `K06`, `K08`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Toolbar`, `ToolbarContext`, `ToolbarProps`, `ToolbarRenderProps`.

- [Toolbar.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Toolbar.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
