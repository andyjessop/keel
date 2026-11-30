# Toast implementation contract

Family ID: `toast`. Browser file: `toast.spec.js`. Implementation level: **service and viewport**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

An explicit store owns queue admission/order. Each visible item owns its remaining timeout and pause reasons. The host renders snapshots; the viewport binds semantics and input.

Retain explicit createToastStore ownership and a light-DOM ui-toast viewport. No implicit global notification singleton. The source UNSTABLE names are evidence of upstream maturity, not a reason to omit required behaviour.

**Parts owned by this assignment:** `UNSTABLE_ToastRegion`, `UNSTABLE_ToastList`, `UNSTABLE_Toast`, `UNSTABLE_ToastContent`, `UNSTABLE_ToastQueue`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<ui-toast>
  <div data-ui-part="polite" aria-live="polite"></div>
  <div data-ui-part="urgent" aria-live="assertive"></div>
  <div data-ui-part="list"><!-- host-rendered keyed toast items --></div>
</ui-toast>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Queue | Existing Keel cap three, newest visible first and later overflow queued. Provide a configurable cap/admission policy to express the audited queue capability; keep the cap-three default explicit. |
| Lifetime | push/add, dismiss/close, clear, subscribe/snapshot and destroy; stable IDs and close notifications. |
| Timeout | Keel 5000 ms default; errors and actionable notifications persist absent explicit duration. Start timeout when visible, not when queued. |
| Pauses | Independent hover, focus, document-hidden and explicit pause reasons. Removing one reason does not remove others. |
| Source distinction | RAC direct ToastQueue max-visible defaults Infinity; useToastState defaults one. Neither is Keel's cap-three default. |
| Announcements | Explicit urgent true uses assertive; ordinary items polite. Item kind is not the shared operation result. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `ToastListProps` | `aria-label` | `'Notifications'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Queue admission and per-item timing are separate flat owners. Removing an item admits the next queued item and starts its timeout exactly once.
- Pause stores remaining duration; resume does not reset to the original duration or expire while another pause reason remains.
- Action activation and dismissal are distinct outcomes. Define whether an accepted action closes the item; do not invent success from a callback returning.
- Never focus a newly added toast automatically. If the user focuses a toast and dismisses it, recover focus within the notification flow or to an eligible prior target.
- Use persistent live regions with de-duplicated announcements. A rerender/subscription must not announce old items again.
- The current ui-toast owns/destroys its store on disconnect; reconnection gets a fresh store. A host-supplied external store needs an explicitly distinct lifetime contract.

## Public state projections

Viewport/item focus remains native; item presence follows the shared extension. Do not map visual kind to data-ui-result unless an actual operation owns that result. Queueing does not mean loading.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| queued | ADMIT | capacity available | visible | Publish item and start its duration if finite. |
| visible | PAUSE | new reason | paused | Store remaining duration; cancel timer. |
| paused | RESUME_REASON | no reasons remain | visible | Start timer for remaining duration. |
| visible or paused or queued | DISMISS_OR_TIMEOUT | current item generation | closed | Remove once, notify once and admit next. |
| any live item | STORE_DESTROY | always | closed | Cancel timers/subscriptions without late notifications. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **TOAST-001** — Default cap-three ordering, overflow admission and configurable-cap semantics preserve stable IDs.
- **TOAST-002** — Queued items do not time out before becoming visible; newly admitted items start once.
- **TOAST-003** — Default timeout, explicit timeout, persistent errors and persistent action items follow the distinct policy.
- **TOAST-004** — Hover, focus, document-hidden and explicit pause reasons compose; removing one cannot resume while another remains.
- **TOAST-005** — Timeout versus manual close/action/clear are exercised in both orders with one close notification.
- **TOAST-006** — Repeated dismiss/clear/destroy calls are idempotent and leave no timers or subscribers.
- **TOAST-007** — New subscribers see the current snapshot without replaying user actions or duplicate announcements.
- **TOAST-008** — Polite versus urgent announcements, title/description and close-button names are correct.
- **TOAST-009** — Adding toasts does not steal focus; dismissing a focused first/last/only toast restores a valid target.
- **TOAST-010** — Disconnect destroys the owned store; a fresh reconnect receives no obsolete timeout completion.
- **TOAST-011** — Unstable upstream aliases are recorded in the parity ledger while the adopted component behaviour remains fully tested.
- **TOAST-012** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **TOAST-013** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **TOAST-014** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **TOAST-015** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K07`, `K17`, `K24`, `K25`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `QueuedToast`, `ToastListProps`, `ToastOptions`, `ToastProps`, `ToastRegionProps`, `ToastRegionRenderProps`, `ToastRenderProps`, `UNSTABLE_Toast`, `UNSTABLE_ToastContent`, `UNSTABLE_ToastList`, `UNSTABLE_ToastQueue`, `UNSTABLE_ToastRegion`, `UNSTABLE_ToastStateContext`.

- [Toast.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Toast.tsx)
- [react-stately/src/toast/useToastState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/toast/useToastState.ts)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
