# Menu implementation contract

Family ID: `menu`. Browser file: `menu.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

One menu-tree owner controls the open submenu path. Section selection owners remain distinct from item action dispatch. Native overlay observations determine actual visibility.

Enhance a native trigger and named menu popup, including host-rendered sections and submenu triggers. Use menu semantics for commands/options rather than ordinary navigation containers.

**Parts owned by this assignment:** `MenuTrigger`, `Menu`, `MenuItem`, `MenuSection`, `SubmenuTrigger`, `MenuLoadMoreItem`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<ui-menu>
  <button type="button" data-ui-part="trigger">Actions</button>
  <div id="actions" data-ui-part="popup" popover="auto" aria-label="Actions">
    <button type="button" data-ui-part="item" data-ui-key="rename">Rename</button>
  </div>
</ui-menu>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Trigger | Press, long-press and context-menu modes; requested-open intent follows the shared native-visibility adaptation. |
| Collection/actions | Stable key/textValue/value; onAction-style keyed notifications, disabled keys, close-on-select and wrapping. |
| Selection | Menu or independently selected sections support check/radio semantics; each selection channel has controlled/default ownership. |
| Submenu | Delay defaults to 200 ms in the audited source. The open path, child relationship and pointer transit policy are explicit. |
| Content | Links, separators, section headings, shortcut display, load-more and selection indicators are supported parts. Shortcut text does not register a shortcut. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `MenuLoadMoreItemProps` | `scrollOffset` | `1` |
| `MenuProps` | `escapeKeyBehavior` | `'clearSelection'` |
| `MenuTriggerProps` | `trigger` | `'press'` |
| `SubmenuTriggerProps` | `delay` | `200` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Enter/Space activation opens at the defined eligible item; ArrowDown/ArrowUp open first/last. Retain a named empty popup target if no item is eligible.
- One native activation produces one action. A cancelled press produces none. A selected checkable item may keep its menu open under its item/section close policy.
- Submenu keys follow RTL. Escape closes the deepest owned surface and restores its parent trigger before considering ancestor dismissal.
- Coordinate pointer transit into submenus through owned timers; entering one sibling invalidates obsolete delayed opens.
- Context menus position against the invocation point; keyboard context-menu invocation uses a valid focus-relative anchor.
- Outside dismissal preserves newly established outside focus. Tab closure leaves sequential navigation coherent.
- Requested-open control must be ledgered as intent control; native closing cannot be vetoed by a stale accepted snapshot.

## Public state projections

Actual open on each relevant surface/trigger; expanded on submenu triggers where required. Selected represents committed check/radio menu selection. Empty on menu; disabled/pressed/highlighted on items. Structural submenu metadata is finite.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| closed | OPEN_REQUEST | enabled and accepted | opening | Request native show; retain intended first/last/focus-relative target. |
| opening | NATIVE_OPEN | actual visibility observed | open | Publish actual open and focus the eligible intended item. |
| open | SUBMENU_INTENT | eligible branch | open | Start generation-owned transit/open timer. |
| open | SUBMENU_TIMER | current branch generation | open | Open child and close obsolete sibling path. |
| open | ITEM_ACTIVATE | enabled; request accepted | open or closing | Emit one action/selection; request native hide if close policy requires it. |
| open | ESCAPE | deepest owned surface | closing | Request closing of this level only. |
| open or opening or closing | NATIVE_CLOSED | actual close observed | closed | Reconcile the open path; restore focus only when owned. |
| any attached | DISCONNECT | always | detached | Close owned child surfaces; release timers/observers. |

A native show failure or cancellation returns the pending request to a non-open state. Observations may be sampled immediately after a successful native command and reconciled again on native events; a request alone never establishes actual visibility. Opening/closing intent and suppression are private interaction phases, while the public open token is derived from the native owner.

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **MENU-001** — Press, long-press and pointer/keyboard context-menu triggers open once at the intended target.
- **MENU-002** — First/last focus, typeahead, Home/End, wrap, empty menus and all-disabled menus have deterministic targets.
- **MENU-003** — Mouse/keyboard/touch press cancellation cannot trigger an action; enabled activation fires exactly once.
- **MENU-004** — Links preserve native modifiers and target behaviour without duplicate command dispatch.
- **MENU-005** — Checkbox and radio menu items expose aria-checked and section-local selection; refusal preserves the previous committed value.
- **MENU-006** — Item/section close-on-select on/off distinguishes selection from dismissal.
- **MENU-007** — Submenu delay, sibling switching, pointer transit, child removal and late timer delivery preserve one valid open path.
- **MENU-008** — RTL changes logical submenu opening/closing keys without changing vertical navigation.
- **MENU-009** — Escape closes only the active child menu; a parent dialog stays open until its own dismissal input.
- **MENU-010** — Outside click and Tab closure preserve correct focus destination; host-controlled intent does not resurrect native-dismissed popups.
- **MENU-011** — Sections, headings, separators, keyboard shortcut text and load-more items have appropriate non-item semantics.
- **MENU-012** — Load-more requests do not overlap and unloaded item arrival repairs navigation without changing accepted selection.
- **MENU-013** — Removing an open parent or disconnecting during a delayed submenu open leaves no child popup, timer or active descendant.
- **MENU-014** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **MENU-015** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **MENU-016** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **MENU-017** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: `popover`.
Shared capabilities: `K02`, `K03`, `K04`, `K05`, `K06`, `K07`, `K08`, `K09`, `K14`, `K15`, `K17`, `K18`, `K19`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Menu`, `MenuContext`, `MenuItem`, `MenuItemProps`, `MenuItemRenderProps`, `MenuLoadMoreItem`, `MenuLoadMoreItemProps`, `MenuProps`, `MenuSection`, `MenuSectionProps`, `MenuStateContext`, `MenuTrigger`, `MenuTriggerProps`, `RootMenuTriggerStateContext`, `SubmenuTrigger`, `SubmenuTriggerProps`.

- [Menu.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Menu.tsx)
- [react-stately/src/menu/useMenuTriggerState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/menu/useMenuTriggerState.ts)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
