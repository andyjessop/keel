# SearchField implementation contract

Contract ID: `search-field`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 3.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The search field owns editable query text, clear behaviour and a submit request. It does not own suggestion loading, filtering results or a network search. The input retains native editing; the clear button is a subordinate action.

Owned public parts: `SearchField`.

Dependencies: `text-field`, `button`.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<ui-search-field>
  <label for="search-query" data-ui-part="label">Search</label>
  <input id="search-query" data-ui-part="input" type="search" name="query">
  <button type="button" data-ui-part="clear">Clear search</button>
  <span data-ui-part="error" hidden></span>
</ui-search-field>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `value / defaultValue` | String query channels; the source default input type is search. |
| `submit behaviour` | An explicitly configured search-submit handler owns Enter. Without that handler, preserve normal form submission. Freeze the DOM event mapping and cancellation policy before dispatch. |
| `clear behaviour` | Clear requests empty text and notifies once; retain or restore input focus, including touch. |
| `disabled / readOnly and field validation` | Same applicable field options as the source; neither disabled nor read-only permits clearing. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Escape clears a nonempty editable search and consumes that interaction. When empty, Escape remains available to its parent unless another descendant interaction owns it.
- A nested autocomplete must arbitrate Escape and Enter before an ancestor dialog/form; the same key cannot clear, select and dismiss independently.
- Project empty on the field. Loading/result states belong to the host operation or collection owner.
- Clearing text and cancelling a network query are separate actions. A late host result must not change the accepted query.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

Use empty, editing and detached interaction modes, or equivalent flat modes where empty is derived context. INPUT, CLEAR, ESCAPE, SUBMIT and HOST_VALUE pass explicit editability/ownership guards. CLEAR emits one empty-value request, then focus restoration owned by the current attachment. Pending data requests are outside this owner.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `search-field.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **SEARCH-FIELD-001** Clear nonempty input by button and Escape; assert one clear notification, one value request and retained input focus.
- **SEARCH-FIELD-002** Press Escape when empty, disabled or read-only; verify which ancestor receives it and that no unauthorised clearing occurs.
- **SEARCH-FIELD-003** Press Enter with and without a configured search-submit owner in a native form; it causes one search request or one normal form submission.
- **SEARCH-FIELD-004** Place the field inside autocomplete and a dialog; select/clear/dismiss key ownership follows the innermost active interaction.
- **SEARCH-FIELD-005** Exercise clear while composing text and with touch focus; preserve the native editing/composition policy.
- **SEARCH-FIELD-006** Reject a controlled clear and then accept one. Empty projection and visible text follow accepted state.
- **SEARCH-FIELD-007** Deliver a previous host search response after a clear/new query; the field’s value cannot be restored by obsolete work.
- **SEARCH-FIELD-008** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **SEARCH-FIELD-009** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **SEARCH-FIELD-010** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **SEARCH-FIELD-011** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **SEARCH-FIELD-012** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **SEARCH-FIELD-013** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`SearchField`, `SearchFieldProps`, `SearchFieldRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [SearchField.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/SearchField.tsx).
- [useSearchField.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/searchfield/useSearchField.ts).
- [useSearchFieldState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/searchfield/useSearchFieldState.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
