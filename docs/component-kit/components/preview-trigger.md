# PreviewTrigger implementation contract

Family ID: `preview-trigger`. Browser file: `preview-trigger.spec.js`. Implementation level: **4**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

A trigger-intent controller coordinates hover/focus/long-press with one nonmodal popup owner. Interactive content belongs to its existing controls.

Bind a trigger to a nonmodal Popover. A wrapper is an optional attachment boundary. Keep this distinct from text-only Tooltip.

**Parts owned by this assignment:** `PreviewTrigger`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<span data-ui-root>
  <a href="/profile" data-ui-part="trigger">Profile</a>
  <div data-ui-part="popup" popover="auto"><button type="button">Follow</button></div>
</span>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Intent | Hover and keyboard-visible focus both use the 600 ms warm-up default; long press opens immediately. closeDelay defaults to 200 ms. |
| Value | Requested open intent/default and actual popup state; disabled cancels pending intent. |
| Composition | Nonmodal popup with interactive content, reference/placement coordination and optional shared warm-up policy. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `PreviewTriggerProps` | `delay` | `600` |
| `PreviewTriggerProps` | `closeDelay` | `200` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Moving from trigger into preview preserves the open interaction through owned departure grace. Leaving both closes under policy.
- Tab can enter preview controls. Hover opening does not steal focus. Accepted long press opens immediately and moves focus to the popup itself so touch assistive technology can enter the preview.
- Long press can open preview but cancelled gestures and scrolling must not navigate/open accidentally. Ordinary trigger link activation remains native.
- Escape dismisses the active preview and suppresses immediate reopening until its initiating interaction ends.
- Opening another preview invalidates old pending intent under an explicit coordinator, not an unowned module singleton.

## Public state projections

Actual open on the owning composition. Trigger/popup focus stays native. Timing/presence do not become loading or working.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| closed | QUALIFYING_ENTER | enabled | waiting | Start open timer with owner generation. |
| waiting | OPEN_TIMER | still qualifying/current | opening | Request the nonmodal popup owner to show. |
| closed or waiting | LONG_PRESS | accepted current gesture | opening | Request immediate opening and record touch-focus entry policy. |
| opening | NATIVE_OPEN | actual popup visibility observed | open | Publish actual open; move focus only for the defined long-press policy. |
| open | LEAVE_BOTH | no focus/hover owner | leaving | Start close grace timer. |
| leaving | REENTER | qualifying interaction | open | Cancel close timer. |
| leaving | CLOSE_TIMER | current generation and no qualifying interaction | closing | Request native hide; wait for actual close observation. |
| open or opening or waiting or leaving | ESCAPE_CANCEL_DISABLE | always | closing or suppressed | Cancel timers; request dismissal of only this preview. |
| open or opening or closing | NATIVE_CLOSED | actual close observed | suppressed or closed | Reconcile visibility and initiating-interaction suppression. |
| suppressed | INITIATOR_END | always | closed | Permit the next distinct interaction. |

A native show failure or cancellation returns the pending request to a non-open state. Observations may be sampled immediately after a successful native command and reconciled again on native events; a request alone never establishes actual visibility. Opening/closing intent and suppression are private interaction phases, while the public open token is derived from the native owner.

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **PREVIEW-TRIGGER-001** — Hover and keyboard-visible focus use the warm-up delay; rapid Tab transit does not open a preview. Accepted long press opens immediately and places focus on the popup.
- **PREVIEW-TRIGGER-002** — Pointer transfer into preview and between preview controls does not dismiss prematurely.
- **PREVIEW-TRIGGER-003** — Tab enters/exits interactive content and Escape restores only legitimately owned focus.
- **PREVIEW-TRIGGER-004** — Normal anchor activation, modified click and long-press cancellation remain distinct.
- **PREVIEW-TRIGGER-005** — Leaving both trigger/content closes after grace; reentry cancels that exact timer.
- **PREVIEW-TRIGGER-006** — Disabled and disconnected triggers invalidate pending opens and do not leave a popup visible.
- **PREVIEW-TRIGGER-007** — Two previews warming/opening concurrently preserve coordinator ownership without duplicate global listeners.
- **PREVIEW-TRIGGER-008** — Controlled opening intent refusal and actual native dismissal remain correctly separated.
- **PREVIEW-TRIGGER-009** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **PREVIEW-TRIGGER-010** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **PREVIEW-TRIGGER-011** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **PREVIEW-TRIGGER-012** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: `popover`.
Shared capabilities: `K02`, `K03`, `K04`, `K07`, `K14`, `K15`, `K16`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `PreviewTrigger`, `PreviewTriggerProps`.

- [PreviewTrigger.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/PreviewTrigger.tsx)
- [Preview trigger interaction source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/tooltip/usePreviewTrigger.ts)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
