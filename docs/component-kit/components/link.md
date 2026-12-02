# Link implementation contract

Contract ID: `link`. Audit boundary: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Implementation level: 1 native; 3 for enhanced press or router binding.

This assignment implements the complete audited behavioural family, including its named parts. It does not create a React API. All requirements below are mandatory unless an explicit source-to-Keel disposition in the orchestrator-approved contract states why a source facility belongs to native HTML, host rendering or a later framework adapter.

## Required context

- [Shared implementation rules](../contracts/shared-rules.md).
- [Browser testing contract](../contracts/browser-tests.md).
- [Full audit](../reference/react-aria-audit.md).
- [Exact source API catalogue](../reference/api-catalogue.json).

Read the linked shared documents in full. Read this family’s source declarations and the inherited operational members in the catalogue. Before dispatch, the orchestrator must attach the completed option/event/part mapping and requirement matrix. Do not let an implementation worker silently choose an unresolved public contract.

## Ownership and anatomy

The native anchor owns navigation. Enhancement may normalise activation or adapt navigation to an explicitly supplied host router. Selection in a containing collection is a separate owner. No custom element replaces ordinary anchor semantics.

Owned public parts: `Link`.

Dependencies: shared foundation only.

The following markup names the semantic parts. It is an implementation contract, not a claim that these new entrypoints already exist. Preserve existing canonical tags and export paths when the orchestrator reconciles the repository.

```html
<a href="/settings" data-ui-part="link">Settings</a>
```

## Options and value channels

The spellings below are Keel implementation policy. Source spellings remain in the catalogue. `.options` replaces a complete snapshot. Use native attributes for native element facilities; do not turn functions, objects or sets into JSON attributes.

| Channel or option | Contract |
| --- | --- |
| `href / target / rel / download / hrefLang / ping / referrerPolicy` | Preserve the native anchor facilities on its actual navigation surface. |
| `disabled` | Prevent navigation and enhanced activation under the documented disabled contract; keep disabled semantics explicit because anchors have no native disabled attribute. |
| `aria-current` | Native ARIA value supplied by the route/location owner. Map the applicable current condition to the current token without changing the destination. |
| `autoFocus / excludeFromTabOrder / preventFocusOnPress` | Apply the source-supported focus policies without removing native context-menu and modified activation behaviour. |
| `router binding` | Optional host integration. No React router dependency. Ordinary modified activation and external targets remain browser-owned. |

Map source `isDisabled`, `isReadOnly`, `isRequired` and `isInvalid` to `disabled`, `readOnly`, `required` and `invalid` only where this family actually exposes them. A shared option name does not confer unsupported behaviour. Native `name`, `value`, `form`, input attributes and submission overrides remain attached to the correct native part.

Controlled change notifications use the shared request/acceptance protocol. `.options` updates reconcile accepted state without emitting a user request. Component-specific notifications must be listed in the completed event mapping with detail type, reason union, cancellation rule and bubbling/composition behaviour.

## Behaviour and DOM projection

- Do not give links button semantics merely because their appearance might later resemble a button.
- A source link with no href needs an explicit role, focus and activation contract; it must not pretend that browser navigation exists. Prefer a real href for navigational cases.
- Map current only from the declared current-location meaning. Disabled/current styling is not a permission to intercept arbitrary navigation.
- Press normalisation shares the Button interaction capability and must not consume copy-link, context menu, download or modified navigation.

Use the existing common state vocabulary. `disabled`, `readonly`, `invalid`, `checked`, `mixed`, `selected`, `pressed`, `current` and `open` describe different facts. Project only applicable facts on their owner. Configuration, value data and renderer coordinates are not activity states. Family metadata such as a date segment type or a channel name needs a defined public attribute; additions must enter the shared projection registry before implementation.

## State machine contract

An enhanced link uses the shared press machine. Native navigation is an effect accepted only for the current enabled activation; it is not a pending operation owned by the link. A router request has a distinct host acceptance boundary. DISABLE/DISCONNECT cancel an unfinished press; HOST_ROUTE updates current metadata without emitting navigation.

For every scripted owner, include attachment, complete options replacement, refresh, disconnect, reconnect, adoption and idempotent destroy in the transition table. Every guard and effect has one authority. DOM listeners report events; they do not mutate lifecycle state independently. Native observations remain authoritative for native operations. Timers, observers, pointer resources and callbacks carry an attachment or operation generation where stale work is possible.

## Browser acceptance cases

Keep the component browser tests in one file, `link.spec.js`. Use the shared reusable page fixture. Replace the fixture root’s `innerHTML` between cases; use plain JavaScript and the real component modules. Do not import React, Keel CSS, a theme or a visual reset. Apply the shared policy for any required functional geometry. These cases are a coverage floor, not permission to omit other finite source modes or boundary values.

- **LINK-001** Normal click and Enter preserve href navigation and one activation; Space keeps native anchor semantics.
- **LINK-002** Ctrl/Meta/Shift/Alt variants, target=_blank, external targets, download and context-menu/copy-link retain their distinct native meanings. Use observed page/navigation/download events where applicable.
- **LINK-003** Disabled links suppress mouse, keyboard and virtual activation without mutating href or current route unexpectedly.
- **LINK-004** A link inside a selectable item retains modified activation while ordinary selection follows the collection contract.
- **LINK-005** Host current-route replacement changes aria-current and the current token without stealing focus or navigating.
- **LINK-006** A declared href-less link exposes its defined accessible role and activation behaviour; a decorative or inert element is not silently made navigable.
- **LINK-007** Initialise the complete native/component markup by innerHTML; verify accessible names, native/ARIA relationships, owned state attributes and readiness without loading a stylesheet. Repeat with property values assigned before custom-element upgrade where a custom element is part of this family.
- **LINK-008** Replace a complete options snapshot after attachment, then replace relevant child parts under the documented refresh lifecycle. Verify stale options disappear, nested component boundaries remain excluded and one user action produces one request or notification.
- **LINK-009** For every controlled value channel, reject one request, accept another synchronously, then supply an external replacement. Assert committed value, DOM semantics and submitted value agree; an options update emits no user request. Mark non-value families not applicable with the reason.
- **LINK-010** Disconnect during the family’s active interaction, reconnect the same element, replace its fixture and exercise the previous target again. Verify no stale listeners, timers, observers, pointer capture, announcements or completion callbacks affect the new instance.
- **LINK-011** Run two simultaneous instances and a nested composition. Their values, IDs, part queries, focus ownership and events remain independent. Destroy restores only controller-owned attributes which still equal its last write; later host changes survive.
- **LINK-012** Run the case sequence twice on the same page and in a deterministic alternative order. After each innerHTML replacement, the shared leak/reset assertions return to their recorded baseline. A failure must identify its requirement ID and cannot be hidden by a whole-page reload.

## Source surface and closure

Account for these exported source names and their types. The catalogue contains exact declarations and inherited members; the behavioural chapter supplies interaction rules. Record one disposition for every relevant member: implemented in this family, provided by a named shared capability/native part, mapped to host composition, or framework-only. A missing required behaviour remains incomplete.

`Link`, `LinkProps`, `LinkRenderProps`.

Inspect source tests for additional observable edge cases. Do not copy tests which merely restate the implementation, and do not treat a declaration as proof that a browser or assistive technology scenario passed.

## Evidence

- [Link.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Link.tsx).
- [useLink.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/link/useLink.ts).
- [usePress.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/usePress.ts).

## Completion evidence

Return the public contract, implementation paths, exact browser command and projects run, passing requirement IDs, property/part/state coverage matrix, remaining evidence gaps and shared dependency changes requested. The orchestrator owns shared-file integration and final parity closure. A skipped scenario, unsupported required mode or unresolved source mapping prevents this family being reported complete.
