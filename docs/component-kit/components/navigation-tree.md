# NavigationTree implementation contract

Family ID: `navigation-tree`. Browser file: `navigation-tree.spec.js`. Implementation level: **2 or 4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The host/router owns selectedRoute. A hierarchy owner controls expansion. Current-route state does not become generic selected-key state.

Use native navigation links and disclosure controls. Adopt the audited tree keyboard contract only for the tree-enhanced variant; simple nested navigation remains native composition.

**Parts owned by this assignment:** `NavigationTree`, `NavigationTreeItem`, `NavigationTreeItemContent`, `NavigationTreeSection`, `NavigationTreeHeader`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<nav aria-label="Documentation">
  <div data-ui-root>
    <a data-ui-part="item" data-ui-key="intro" href="/intro">Introduction</a>
  </div>
</nav>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Route | selectedRoute matches item href; define exact matching and duplicate-route policy before dispatch. |
| Expansion | expandedKeys/defaultExpandedKeys and requests are independent of current route. |
| Parts | Items/content, sections/headers and native links. Preserve child Tab-oriented navigation. |
| Excluded semantics | No generic Tree selection, DnD or row-action API is implied; retain the deliberately narrower source contract. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `NavigationTreeItemProps` | `focusMode` | `'row'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Mark exactly the matching route current according to the explicit duplicate policy. Unmatched routes produce no false current item.
- Current ancestors receive a separately named projection; they are not selected or current pages themselves.
- Changing routes must not steal focus or unexpectedly scroll the full document. If reveal/scroll-to-current is supported, scope it to the declared scroll owner.
- Link activation preserves native target and modifier semantics; router integration is an optional host action.
- Collapsing a branch preserves route identity and follows the focus recovery policy for a focused descendant.

## Public state projections

Current token and aria-current="page" on current link; expanded on branch controls. Ancestor-current is a globally registered extension. Do not publish selected as a synonym for current.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| ready | ROUTE_UPDATE | host snapshot accepted | ready | Recompute current/ancestor paths without moving focus. |
| ready | EXPANSION_REQUEST | enabled and accepted | ready | Reconcile descendants and collapse focus recovery. |
| ready | NAVIGATE | key belongs to tree policy | ready | Move navigation focus without changing current route. |
| ready | LINK_ACTIVATE | native navigation eligible | ready | Preserve browser navigation; emit optional observation once. |
| ready | DISCONNECT | always | detached | Release hierarchy and route bindings. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **NAVIGATION-TREE-001** — Exact, unmatched and duplicate route values produce the documented current/ancestor markers.
- **NAVIGATION-TREE-002** — Route changes while focus is elsewhere do not steal focus.
- **NAVIGATION-TREE-003** — A current route in a collapsed branch retains identity; optional reveal policy is explicit and tested.
- **NAVIGATION-TREE-004** — Controlled/default expansion and refusal are independent from route updates.
- **NAVIGATION-TREE-005** — Modified click, middle click, target and browser link actions preserve native behaviour.
- **NAVIGATION-TREE-006** — Tab-oriented child navigation, branch keys, RTL and collapse focus recovery remain coherent.
- **NAVIGATION-TREE-007** — Dynamic sections, removed branches and reordering preserve stable key/route identity.
- **NAVIGATION-TREE-008** — Reveal-to-current scrolls only the intended container and respects an explicit user scroll position policy.
- **NAVIGATION-TREE-009** — Generic selection or drag APIs are not accidentally inherited onto the narrower public element.
- **NAVIGATION-TREE-010** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **NAVIGATION-TREE-011** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **NAVIGATION-TREE-012** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **NAVIGATION-TREE-013** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: `tree`, `link`.
Shared capabilities: `K01`, `K04`, `K05`, `K07`, `K08`, `K10`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `NavigationTree`, `NavigationTreeContext`, `NavigationTreeHeader`, `NavigationTreeHeaderProps`, `NavigationTreeItem`, `NavigationTreeItemContent`, `NavigationTreeItemContentProps`, `NavigationTreeItemContentRenderProps`, `NavigationTreeItemProps`, `NavigationTreeItemRenderProps`, `NavigationTreeItemStateContext`, `NavigationTreeProps`, `NavigationTreeRenderProps`, `NavigationTreeSection`, `NavigationTreeSectionProps`.

- [NavigationTree.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/NavigationTree.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
