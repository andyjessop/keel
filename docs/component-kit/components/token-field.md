# TokenField implementation contract

Family ID: `token-field`. Browser file: `token-field.spec.js`. Implementation level: **5**.

## Required reading and scope

Read [shared rules](../contracts/shared-rules.md), [browser testing rules](../contracts/browser-tests.md), the matching chapter in the [React Aria audit](../reference/react-aria-audit.md), and the named declarations in [the API catalogue](../reference/api-catalogue.json). This contract and the orchestrator's resolved source-member ledger are the assignment input. No unresolved default, event payload or source capability may be hidden by an implementation assumption.

Implement the complete adopted behaviour described here, including complex modes. React rendering APIs and public React hooks are deferred; their underlying component capabilities are not. Native primitives and structural parts remain native where the hierarchy permits them.

## Owner and component boundary

A framework-independent editor model owns ordered text/token segments and selected range. An editor controller owns composition/edit history and a dedicated renderer maps model positions to DOM selection.

Provide a light-DOM custom-element/editor boundary with a reusable model. Plain tags beside an input are a different capability and do not satisfy this assignment.

**Parts owned by this assignment:** `TokenField`, `TokenInput`, `Token`, `TokenFieldValue`.

The following markup shows the required anatomy, not a frozen registration name or a substitute for the full part/attribute mapping. The orchestrator freezes public tags and source-member adaptations in the dispatch packet before implementation. Preserve existing canonical Keel names where they already exist.

```html
<div data-ui-root>
  <label id="message-label">Message</label>
  <div data-ui-part="input" contenteditable="true" role="textbox" aria-labelledby="message-label"></div>
</div>
```

## Public options and value channels

| Channel | Contract |
| --- | --- |
| Value | Controlled/default TokenFieldValue-style ordered text/token segments with typed token values and selected range; not a string or selected-key set. |
| Editing | Range replacement, insertion, boundary deletion, slicing/text conversion, undo/redo and edit coalescing. |
| Input | Composition lifecycle, clipboard, optional newlines, submit policy and keyboard/focus events. |
| Semantics | textbox default, searchbox or combobox composition; disabled/readonly and descriptions. |
| Rendering/forms | Host token rendering through explicit renderer contract; document model serialisation and successful-form participation are frozen before implementation. |

### Source-declared defaults

These are exact default annotations from the pinned public type graph, including inherited and part contracts. They describe source behaviour. Explicit Keel policies above, such as manual tab activation or existing tooltip timings, take precedence and remain visible in the parity ledger. Unannotated defaults must be resolved from implementation before dispatch.

| Source declaration | Member | Source default |
| --- | --- | --- |
| `TokenFieldProps` | `role` | `'textbox'` |

Use the shared complete-options snapshot rules and controlled/uncontrolled ownership protocol. Complex values are JavaScript properties, not lossy attribute encodings. Native form data, DOM IDs and application keys have separately defined representations. Family-specific notifications are additions to the shared event contract and require one centrally recorded name, payload, cancelability and ordering before dispatch.

## Behaviour and semantic contract

- Keep text positions, token boundaries and DOM ranges consistent through every accepted edit. Tokens are atomic for selection/deletion, while text uses grapheme/word boundaries.
- Treat composition as an explicit lifecycle. Do not re-render a composing range in a way that corrupts the input method.
- A controlled refusal restores the accepted document and selection without duplicating beforeinput/input commits or losing the composition contract.
- Cut/copy/paste preserve the defined plain-text and structured transfer formats. Untrusted HTML is not executed as an editing payload.
- Undo/redo groups edits by the declared coalescing policy and includes document/selection changes together.
- Multiline Enter inserts a newline where allowed; submit behaviour is explicit and independent from token selection.
- No fake hidden string can claim typed-document form parity. Serialisation identifies text/token kinds and values according to the accepted public schema.

## Public state projections

Disabled/readonly on the field and input semantics; selected on atomic token parts. Empty derives from the document model. Composition and rendering phase are internal unless explicitly projected. Suggestions may own separate loading/stale/result.

Maintain the agreed independent readiness, activity, result and token-state axes. Do not leak private machine names as the public API or add a local spelling for a shared state. Native-only compositions omit manufactured enhancement state.

## Flat machine contract

The rows below define the required transition responsibilities. Keep independent owners as separate small flat machines rather than enumerating their Cartesian product. Expand each combined event/state row into the concrete legal transitions before implementation; include ignored/rejected events, guards and effects in the executable table. Native-only rows intentionally require no JavaScript lifecycle.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| idle | BEFORE_INPUT_OR_EDIT_COMMAND | editable and valid model range | editing | Compute proposed document/range transaction. |
| editing | ACCEPT_OR_REJECT | matching host revision | idle | Commit accepted model/history or restore prior document/selection. |
| idle | COMPOSITION_START | editable | composing | Pin composition range and generation. |
| composing | COMPOSITION_UPDATE | current generation | composing | Update composition without duplicate committed history. |
| composing | COMPOSITION_END | current generation | idle | Commit one composed edit under ownership policy. |
| idle | UNDO_OR_REDO | history entry exists | idle | Restore document and selection atomically. |
| any attached | DISCONNECT | always | detached | Release selection/input bindings and invalidate suggestions/render completions. |

All listeners, observers, timers, animation frames, capture, temporary writes and asynchronous completions have an attachment/operation owner. Destroy is idempotent. Native observations remain authoritative. A stale callback or destroyed handle cannot mutate a replacement attachment. No framework adapter owns another copy of these transitions.

## Browser acceptance requirements

Use one reused page for this component test file and replace the fixture's `innerHTML` between independent cases, following the shared cleanup protocol. Use plain JavaScript, actual DOM inputs and the real component entrypoint. Do not import React or theme CSS. Parameterise finite variants and boundary values; expand each numbered requirement into independently reportable cases where necessary.

- **TOKEN-FIELD-001** — Empty, text-only, token-only and mixed documents round-trip with stable typed token values and selection ranges.
- **TOKEN-FIELD-002** — Insertion/replacement at start/end and across mixed text/token ranges produces the correct document.
- **TOKEN-FIELD-003** — Backward/forward grapheme and word deletion, token-boundary deletion and multi-token selection are atomic where required.
- **TOKEN-FIELD-004** — IME composition, dead keys, combining characters, emoji and bidirectional text preserve document and caret consistency.
- **TOKEN-FIELD-005** — Controlled acceptance/refusal and external document replacement cannot duplicate edits or leave stale DOM selection.
- **TOKEN-FIELD-006** — Undo/redo and typing/delete coalescing restore both document and selection, including token edits.
- **TOKEN-FIELD-007** — Copy/cut/paste cover plain text and supported structured tokens; pasted HTML cannot execute scripts or forge privileged state.
- **TOKEN-FIELD-008** — Readonly and disabled configurations have the correct focus/selection/edit restrictions; readonly token inspection remains usable.
- **TOKEN-FIELD-009** — Single-line submit and multiline Enter are distinct; modifier-key submission follows the frozen contract.
- **TOKEN-FIELD-010** — Renderer updates, token removal and rapid focus changes restore selection only for the current generation.
- **TOKEN-FIELD-011** — Named form submission/reset serialises the accepted document according to the explicit schema; contenteditable alone is not treated as a form control.
- **TOKEN-FIELD-012** — Asynchronous mention suggestions do not commit obsolete query results or overwrite an active composition.
- **TOKEN-FIELD-013** — Real browser input/selection coverage is required; unsupported OS-level IME evidence is reported separately and not replaced by synthetic-event claims.
- **TOKEN-FIELD-014** — For every scripted variant, property-before-upgrade, late required parts, complete options replacement and synchronous reconciliation meet the shared attachment contract without duplicate user requests.
- **TOKEN-FIELD-015** — Fixture replacement, disconnect/reconnect, duplicate attachment and an obsolete handle preserve ownership; no listener/timer/observer/portal/stack effect from the removed instance affects the next case.
- **TOKEN-FIELD-016** — Two instances and a nested component remain isolated. Destroy restores only last-owned writes and preserves subsequent host changes.
- **TOKEN-FIELD-017** — Run independent cases twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared reset/leak assertions return to their recorded baseline; do not hide contamination with navigation or a new page.

The source-member ledger adds any inherited or specialised capability not already represented above. Every finite mode/state and transition needs a case; every meaningful data boundary needs representative values; every identified race needs both competing event orders. This is a bounded, traceable coverage requirement, not a claim to enumerate infinitely many strings, numbers or event sequences.

## Dependencies and integration

Component prerequisites: none; use centrally prepared shared capabilities.
Shared capabilities: `K04`, `K06`, `K07`, `K11`, `K12`, `K13`, `K17`, `K23`, `K27`, `K28`, `K29`.

Do not edit another component or shared infrastructure concurrently. Report missing shared capability work to the orchestrator, which assigns one owner and integrates it before dependent work continues. Supporting part integration belongs in this component's browser file; cross-family scenarios must have one explicitly assigned owner.

## Source boundary

Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. The package snapshot is the audit baseline, not a promise about the latest published release.

**Public declarations to reconcile:** `Position`, `TextSegment`, `Token`, `TokenField`, `TokenFieldContext`, `TokenFieldProps`, `TokenFieldRenderProps`, `TokenFieldSegment`, `TokenFieldValue`, `TokenFieldValueOptions`, `TokenInput`, `TokenInputProps`, `TokenInputRenderProps`, `TokenProps`, `TokenRenderProps`, `TokenSegment`.

- [TokenField.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TokenField.tsx)
- [react-stately/src/tokenfield/TokenFieldValue.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/tokenfield/TokenFieldValue.ts)
- [react-stately/src/tokenfield/useTokenFieldState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/tokenfield/useTokenFieldState.ts)

## Completion record

Return the source-member dispositions, accepted contract changes, implementation paths, requirement-to-test IDs, exact browser command/results, uncovered cases and remaining platform evidence. A skipped, quarantined, geometry-blocked or synthetic-only case is not passing browser evidence. Do not report full parity while a required capability is omitted or only documented.
