# TextField implementation contract

Contract ID: `text-field`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 1 native input; 2 field; 3 controlled/validation enhancement.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The actual input or textarea owns native editing, caret, selection and input events. The field owner coordinates accepted string value, labels, descriptions and validation. It must not replace the browser editor with its own key-by-key string implementation.

Owned public parts: `TextField`.

Dependencies: `form`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-text-field>
  <label for="username" data-ui-part="label">Username</label>
  <input id="username" name="username" data-ui-part="input" aria-describedby="username-help">
  <span id="username-help" data-ui-part="description">Choose a public name.</span>
  <span data-ui-part="error" hidden></span>
</ui-text-field>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | String channels; empty string is empty. A placeholder is presentation and never a value or emptiness test. |
| `type / inputMode / enterKeyHint / autoComplete / autoCorrect / spellCheck` | Use correct native input facilities. Type applies to the input, not textarea. |
| `minLength / maxLength / pattern` | Native input constraints where applicable, alongside field validation. |
| `disabled / readOnly / required / invalid / validate / validationBehavior` | Shared field/form contract. |
| `placeholder` | A property/attribute of the actual Input/TextArea part, not an automatically inherited root option. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Preserve IME composition, paste, cut, undo/redo, caret selection, autofill and native beforeinput/input behaviour.
- Native input events carry DOM event payloads; ui-value-request carries the semantic proposed string. Do not turn both into independent commits.
- Expose empty from the accepted/defined editor value; dirty and touched follow the shared baseline and blur contract.
- An external accepted host update must specify its selection/caret reconciliation. It cannot overwrite a later edit through a stale queued callback.
- No rich text, mask, asynchronous validation or counter is implied by TextField parity.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The field has resting, editing and detached states, with native composition as an observed editing condition. INPUT requests a value, HOST_VALUE applies an accepted snapshot, BLUR commits the required display/validation policy and RESET restores the proper baseline. Preserve composition ordering and avoid destructive formatting during partial native edits.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `text-field.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **TEXT-FIELD-001** Exercise input and textarea, empty/nonempty strings, required and optional values, disabled and read-only states.
- **TEXT-FIELD-002** Type, paste, cut, undo/redo and select/replace text using real browser editing; verify caret and event counts.
- **TEXT-FIELD-003** Exercise composition event ordering and a real supported IME path where the test environment provides it. Synthetic composition dispatch is only protocol evidence, not proof of platform IME conformance.
- **TEXT-FIELD-004** Validate min/max length, pattern and synchronous errors in native and aria modes; descriptions and errors stay independently associated.
- **TEXT-FIELD-005** Update a controlled value during editing and refuse a user change; assert DOM, accepted state and submitted value converge without duplicate commits.
- **TEXT-FIELD-006** Compare placeholder visibility with actual emptiness; test zero-like text, whitespace and empty strings according to the explicit value rule.
- **TEXT-FIELD-007** Test dirty and touched across edits, blur, host replacements and form reset; invalid does not imply operation result error.
- **TEXT-FIELD-008** Exercise native form association, implicit submit and autofill observations without replacing the editor or relying only on evaluate assignments.
- **TEXT-FIELD-009** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **TEXT-FIELD-010** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **TEXT-FIELD-011** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **TEXT-FIELD-012** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **TEXT-FIELD-013** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **TEXT-FIELD-014** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`TextField`, `TextFieldProps`, `TextFieldRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [TextField.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TextField.tsx).
- [useTextField.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/textfield/useTextField.ts).
- [Input.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Input.tsx).
- [TextArea.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TextArea.tsx).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
