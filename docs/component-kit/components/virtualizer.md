# Virtualizer implementation contract

Family ID: `virtualizer`. Browser file: `virtualizer.spec.js`. Implementation level: **5**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

A specialist renderer owns which keyed nodes are mounted, measurement and layout application. Collection controllers retain semantic values, selection, hierarchy and focus identity.

Provide an explicit renderer adapter and reusable layout objects. It may create/recycle/remove nodes only inside its declared render region. Ordinary controllers retain their host-owned DOM rule.

**Parts owned by this assignment:** `Virtualizer`, `ListLayout`, `GridLayout`, `WaterfallLayout`, `TableLayout`, `Layout`, `LayoutInfo`, `Point`, `Rect`, `Size`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-part="viewport" data-ui-root>
  <div data-ui-part="render-region" role="listbox" aria-label="Results"></div>
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Layout | List, grid, waterfall, table and custom layout protocol; layout instance/constructor equivalent, layoutOptions and item-size observation. |
| List geometry | Orientation, fixed/estimated row/header/loader sizes, gap/padding, drop-indicator thickness, anchor-to-end and scroll-end threshold. |
| Grid/waterfall | Item sizing, spacing, column count/margins and measured changes. |
| Table geometry | Measured/fixed row/header dimensions and column widths, including sticky/header relationships. |
| Model | Stable keys, visible region, total extent, scroll-to-key, render/update/dispose callbacks and retained focus keys. |
| Observation | Resize/scroll/measurement scheduling belongs to renderer generation; no offscreen selection inferred from mounted nodes. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `GridLayoutOptions` | `minItemSize` | `200 x 200` |
| `GridLayoutOptions` | `maxItemSize` | `Infinity` |
| `GridLayoutOptions` | `preserveAspectRatio` | `false` |
| `GridLayoutOptions` | `minSpace` | `18 x 18` |
| `GridLayoutOptions` | `maxHorizontalSpace` | `Infinity` |
| `GridLayoutOptions` | `maxColumns` | `Infinity` |
| `GridLayoutOptions` | `dropIndicatorThickness` | `2` |
| `GridLayoutOptions` | `loaderHeight` | `48` |
| `GridLayoutOptions` | `direction` | `'ltr'` |
| `LayoutInfo` | `estimatedSize` | `false` |
| `LayoutInfo` | `isSticky` | `false` |
| `LayoutInfo` | `opacity` | `1` |
| `LayoutInfo` | `allowOverflow` | `false` |
| `ListLayoutOptions` | `orientation` | `'vertical'` |
| `ListLayoutOptions` | `rowSize` | `48` |
| `ListLayoutOptions` | `headingSize` | `48` |
| `ListLayoutOptions` | `loaderSize` | `48` |
| `ListLayoutOptions` | `dropIndicatorThickness` | `2` |
| `ListLayoutOptions` | `gap` | `0` |
| `ListLayoutOptions` | `padding` | `0` |
| `ListLayoutOptions` | `rowHeight` | `48` |
| `ListLayoutOptions` | `headingHeight` | `48` |
| `ListLayoutOptions` | `loaderHeight` | `48` |
| `WaterfallLayoutOptions` | `minItemSize` | `200 x 200` |
| `WaterfallLayoutOptions` | `maxItemSize` | `Infinity` |
| `WaterfallLayoutOptions` | `minSpace` | `18 x 18` |
| `WaterfallLayoutOptions` | `maxHorizontalSpace` | `Infinity` |
| `WaterfallLayoutOptions` | `maxColumns` | `Infinity` |
| `WaterfallLayoutOptions` | `dropIndicatorThickness` | `2` |
| `WaterfallLayoutOptions` | `loaderHeight` | `48` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Maintain semantic positions/counts for the whole collection while mounting a subset. Keep active/focused keys represented or move focus through an explicit safe policy before recycling.
- Estimate unmeasured rows then reconcile real measurements without unbounded oscillation. Preserve a stable scroll anchor when preceding sizes change.
- Anchor-to-end follows appended streaming content only while the user remains within the configured end threshold. A deliberate scroll away disables forced following.
- Custom layout extension points and geometry values have explicit units, bounds and invalidation rules.
- A new collection/layout generation invalidates old measurement/render completions and disposes obsolete nodes/resources.
- This capability necessarily needs actual bounded viewport/layout geometry. Follow the shared no-theme/functional-geometry decision; mocks cannot establish scrolling/measurement parity.

## Public state projections

Collection state remains on collection/item owners. Renderer readiness covers a reconciled usable viewport. Orientation/layout/position metadata are structural; item loading uses its loader owner, not a generic virtualising activity.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| unmeasured | CONNECT | valid model/viewport/layout | measuring | Acquire scroll/resize observations and initial measurement. |
| measuring | MEASURED | current generation | ready | Compute visible region; mount required keyed nodes. |
| ready | SCROLL_OR_RESIZE | current viewport | measuring | Schedule bounded measurement/layout pass. |
| ready or measuring | MODEL_OR_LAYOUT_REPLACE | accepted new generation | measuring | Invalidate old results; retain accepted anchor/focus key. |
| ready | SCROLL_TO_KEY | key exists | measuring | Resolve estimated target and refine after measurement. |
| any attached | DISCONNECT | always | detached | Dispose mounted nodes/observers/frames and stale results. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **VIRTUALIZER-001** — List/grid/waterfall/table and a custom layout mount the correct visible keys and preserve full collection counts.
- **VIRTUALIZER-002** — Fixed, estimated and variable sizes converge to real measurements without repeated unbounded layout passes.
- **VIRTUALIZER-003** — Scroll-to-offscreen-key lands on the intended stable item and maintains valid focus/active-descendant semantics.
- **VIRTUALIZER-004** — Focused items leaving the viewport are retained or transitioned under the explicit focus policy before recycling.
- **VIRTUALIZER-005** — Selection and all-selection survive mounted-subset changes, filtering and unloaded pages.
- **VIRTUALIZER-006** — Viewport/column resize, RTL, orientation changes, sections and sticky headers preserve correct coordinates and semantics.
- **VIRTUALIZER-007** — Prepending data and changed earlier item heights preserve the chosen scroll anchor.
- **VIRTUALIZER-008** — Anchor-to-end follows appended content at the end and respects deliberate user scrolling away from the threshold.
- **VIRTUALIZER-009** — Start/end loading sentinels request data once while pending and reconcile current results only.
- **VIRTUALIZER-010** — Replacing layout/model or disconnecting during measurement ignores stale results and disposes obsolete nodes.
- **VIRTUALIZER-011** — Drop indicators and virtualised tree/table rows map coordinates to valid model keys rather than recycled element identity.
- **VIRTUALIZER-012** — Real viewport clipping/scrolling/measurement tests use the approved functional geometry boundary and record unsupported cases honestly.
- **VIRTUALIZER-013** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **VIRTUALIZER-014** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **VIRTUALIZER-015** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **VIRTUALIZER-016** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K05`, `K08`, `K09`, `K15`, `K18`, `K21`, `K22`, `K26`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `GridLayout`, `GridLayoutOptions`, `Layout`, `LayoutInfo`, `ListLayout`, `ListLayoutOptions`, `Point`, `Rect`, `Size`, `TableLayout`, `Virtualizer`, `VirtualizerProps`, `WaterfallLayout`, `WaterfallLayoutOptions`.

- [Virtualizer.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Virtualizer.tsx)
- [react-stately/src/virtualizer/Virtualizer.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/virtualizer/Virtualizer.ts)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
