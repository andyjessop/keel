# Form implementation contract

Contract ID: `form`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 2 native composition; 3 shared field/validation enhancement.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The native form remains the submission/reset/constraint-validation boundary. The shared form capability owns inherited validation configuration, field registration, server-error distribution and displayed validation; it does not own arbitrary HTTP requests. This assignment owns the shared native leaf-part bindings and documentation: Input, TextArea, Label, Text, FieldError, Heading, Header and Keyboard. Other families consume these parts. None requires a custom element solely because React exposes a component.

Owned public parts: `Form`, `Label`, `Input`, `TextArea`, `Text`, `FieldError`, `Heading`, `Header`, `Keyboard`.

Dependencies: shared foundation only.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<form id="account-form">
  <label data-ui-part="label" for="email">Email</label>
  <input id="email" name="email" type="email" data-ui-part="input" aria-describedby="email-help">
  <span id="email-help" data-ui-part="description">Use your work address.</span>
  <span id="email-error" data-ui-part="error" hidden></span>
  <button type="submit">Save</button>
  <button type="reset">Reset</button>
</form>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `action / method / encType / target / autoComplete / autoCapitalize` | Native form facilities. Preserve native submit/reset/invalid events and submitter identity. |
| `validationBehavior` | native or aria. Field override wins over form setting; default native. Native mode blocks invalid submission; aria mode reports validity without depending on native blocking. |
| `validationErrors` | Host-supplied server errors keyed by submitted field name. Define clearing on an accepted value edit and replacement by a new server-error snapshot; stale errors must not return after reset. |
| `field validation` | A validation result contains isInvalid, validationErrors and validationDetails. Synchronous validate is value validation, not an asynchronous network API. |
| `leaf-part native attributes` | Retain correct element-specific semantics and native event payloads. Text/label/heading element choice must fit its owner; a group label need not be an input label. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Retain browser form submission, FormData, external associated controls, implicit Enter submission and reset semantics.
- Associate stable label, description and error IDs with the actual input. Merge owned described-by tokens without removing host tokens.
- Only display FieldError content for displayed invalidity. Default error container is span; block error markup needs a suitable host container.
- Define dirty against the accepted initial/default baseline and touched as the first edit followed by leaving the field; reset clears both. These are Keel policies, not universally inherited RAC selectors.
- Heading uses a real heading at its chosen level; Header uses semantic host markup; Keyboard renders a keyboard description rather than installing shortcut handling.
- The form does not infer a loading state or success merely because submit fired. Enhanced network submission belongs to an explicitly separate operation owner.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

The validation display owner has pristine, reported and detached states. INVALID/SUBMIT_VALIDATE or accepted SERVER_ERRORS enters reported; accepted edits update the relevant field validation and clear only errors invalidated by that edit; RESET returns to pristine and restores default baselines. Host network submissions are outside this machine unless separately assigned. Field registration and association cleanup use the shared attachment lifecycle.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `form.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **FORM-001** Test action/method/encoding/target and submitter name/value, including submit buttons associated from outside the form.
- **FORM-002** Test native validation blocks invalid submission while aria mode communicates invalid state without relying on native blocking; field override beats form default.
- **FORM-003** Test required, pattern, min/max/length and custom synchronous validity on representative native inputs. Verify invalid identifies the correct field and error details.
- **FORM-004** Supply server errors to two names, edit one accepted value, replace the server-error snapshot and reset. Only the documented messages clear; old errors cannot reappear.
- **FORM-005** Exercise reset for uncontrolled and controlled fields. Controlled requests do not prematurely change accepted values; dirty/touched baselines follow the defined rule.
- **FORM-006** Merge and later remove owned description/error IDs while preserving host described-by tokens and host changes after attachment.
- **FORM-007** Render Input, TextArea, Label, Text and FieldError without scripting and with enhancement. Native editing/events and accessible names remain usable.
- **FORM-008** Render Heading, Header and Keyboard as semantic native leaf parts. They gain no fake lifecycle, focus stop or shortcut behaviour.
- **FORM-009** Submit with disabled versus read-only fields and associated external inputs; inspect real FormData rather than controller internals.
- **FORM-010** Replace a field subtree before/during validation and reconnect it. Old registrations must not receive errors or mutate the replacement.
- **FORM-011** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **FORM-012** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **FORM-013** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **FORM-014** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **FORM-015** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **FORM-016** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`Form`, `FormProps`, `Label`, `LabelProps`, `Input`, `InputProps`, `TextArea`, `TextAreaProps`, `Text`, `TextProps`, `FieldError`, `FieldErrorProps`, `Heading`, `Header`, `Keyboard`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [Form.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Form.tsx).
- [useFormValidationState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/form/useFormValidationState.ts).
- [FieldError.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/FieldError.tsx).
- [Label.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Label.tsx).
- [Input.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Input.tsx).
- [TextArea.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TextArea.tsx).
- [Text.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Text.tsx).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
