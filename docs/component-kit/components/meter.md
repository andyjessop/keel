# Meter implementation contract

Family ID: `meter`. Browser file: `meter.spec.js`. Implementation level: **1 or 3**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

The host owns the measured value. A formatting/binding adapter may derive accessible value text but never owns a job or loading lifecycle.

Prefer native meter for a compatible range and semantic contract. Use a role=meter binding only when the full value/name contract requires it. No mandatory custom element.

**Parts owned by this assignment:** `Meter`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<label for="quota">Storage usage</label>
<meter id="quota" min="0" max="100" value="35">35%</meter>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Value | value with minValue 0 and maxValue 100 defaults; define out-of-range normalisation from the pinned source. |
| Text | valueLabel override or locale formatOptions, percent default; derived percentage and value text. |
| Semantics | Measurement only. No indeterminate mode; an absent value does not become an unspecified operation. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `MeterProps` | `value` | `0` |
| `MeterProps` | `minValue` | `0` |
| `MeterProps` | `maxValue` | `100` |
| `MeterProps` | `formatOptions` | `{ style: 'percent' }` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Name the meter and expose a coherent min/max/current range. Keep numerical values separate from formatted text.
- Resolve degenerate ranges without NaN/Infinity leaking into DOM or accessible text.
- Do not add a live announcement for every high-frequency value update.
- Native input attributes and host-supplied low/high/optimum semantics, if supported, remain separate from operation success/error.

## Public state projections

Do not infer activity or result from numerical value. Standard semantic attributes/native properties carry the measurement. Readiness is absent for a native-only meter.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| native | HOST_VALUE_CHANGE | valid host value | native | Browser exposes accepted value. |
| ready | UPDATE | complete valid formatted-range snapshot | ready | Derive normalised numeric/text outputs without user request. |
| ready | DISCONNECT | always | detached | Release any binding; restore owned output. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **METER-001** — Default, custom and fractional ranges expose correct min/max/current values and accessible names.
- **METER-002** — Below-min, above-max, missing/nonfinite and zero-span input obey the explicitly frozen normalisation policy without invalid DOM numbers.
- **METER-003** — Percent, non-percent formats, locale changes and explicit value labels produce correct value text.
- **METER-004** — Host updates emit no user change requests and do not create live-region noise.
- **METER-005** — No indeterminate or loading state is inferred from a low/absent measurement.
- **METER-006** — Native form/navigation behaviour is unchanged and no fake interactive tab stop is introduced.
- **METER-007** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **METER-008** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **METER-009** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **METER-010** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K01`, `K12`, `K19`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Meter`, `MeterContext`, `MeterProps`, `MeterRenderProps`.

- [Meter.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Meter.tsx)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
