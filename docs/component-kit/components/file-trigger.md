# FileTrigger implementation contract

Family ID: `file-trigger`. Browser file: `file-trigger.spec.js`. Implementation level: **3**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The browser owns its native file chooser and FileList. The enhancement binds activation and selection delivery; it does not own an upload lifecycle.

Connect a native button to a native file input. Keep a real file input and support direct native use. No upload component is implied.

**Parts owned by this assignment:** `FileTrigger`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<span data-ui-root>
  <button type="button" data-ui-part="trigger">Choose files</button>
  <input type="file" data-ui-part="input">
</span>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Selection | acceptedFileTypes, allowsMultiple, acceptDirectory and defaultCamera user/environment map to supported native input capabilities. |
| Delivery | Deliver FileList or explicit cancellation according to the adopted event contract; publish one selection per actual chooser result. |
| Disabled | Both trigger and input reconcile disabled state. |
| Forms | If named for native form participation, use the input's form semantics; do not also submit duplicate hidden values. |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Open only through permitted user activation and retain browser security restrictions. No synthetic file path or forged chooser implementation.
- Allow the same file to be selected in successive interactions using an explicit input reset policy. Preserve delivered File references for the host.
- Directory/capture inputs express browser preferences; they are not guarantees that every platform provides the same chooser UI.
- Disconnect invalidates callback authority. It cannot promise to cancel an already-open operating-system dialog.
- File type accept is a chooser filter; the accepting application validates contents.

## Public state projections

Disabled projects on the enhancement root as applicable. Do not publish loading/working/error merely because the chooser is open or cancelled.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| idle | ACTIVATE | enabled trusted interaction | choosing | Invoke native file input. |
| choosing | CHANGE | current attachment | idle | Deliver FileList once; apply reselection reset policy. |
| choosing | CANCEL | browser reports cancellation | idle | Preserve previous accepted host result; do not report upload failure. |
| choosing | DISCONNECT | always | detached | Invalidate callbacks; release listener without pretending OS cancellation. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **FILE-TRIGGER-001** — Keyboard and pointer activation invoke the real file chooser once.
- **FILE-TRIGGER-002** — Single and multiple selection deliver the expected actual File objects.
- **FILE-TRIGGER-003** — Choosing the same file twice produces the documented two deliveries.
- **FILE-TRIGGER-004** — Cancel preserves the previous host selection and does not claim upload error.
- **FILE-TRIGGER-005** — Accept, directory and camera configuration map to native input properties for supported browser capabilities.
- **FILE-TRIGGER-006** — Disabled trigger/input cannot open a chooser or deliver an accepted user selection.
- **FILE-TRIGGER-007** — Disconnect while chooser selection is pending cannot invoke the obsolete attachment; reconnect does not duplicate listeners.
- **FILE-TRIGGER-008** — Named native input contributes form data exactly once and honours reset/disabled behaviour.
- **FILE-TRIGGER-009** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **FILE-TRIGGER-010** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **FILE-TRIGGER-011** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **FILE-TRIGGER-012** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: `button`.
Shared capabilities: `K01`, `K13`, `K23`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `FileTrigger`, `FileTriggerProps`.

- [FileTrigger.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/FileTrigger.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
