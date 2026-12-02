# Parity and completion evidence

## Meaning of equivalent

The target is behavioural equivalence to the adopted capabilities of the pinned React Aria component surface, implemented through Keel's native-first DOM architecture. It is not a promise of identical React prop names, JSX composition, render callbacks, visual styles or compatibility with React internals.

All 55 audited families remain in the target, including specialist families. A native implementation can satisfy a capability. A simple native variant cannot substitute for a richer capability it lacks. Instability or deprecation of an upstream symbol changes the compatibility policy; it does not automatically remove its underlying behaviour.

Track three separate things:

1. **Source coverage:** every relevant source symbol/member has a disposition.
2. **Requirement coverage:** every adopted capability, finite variant, state, transition and boundary has an explicit case.
3. **Executed evidence:** those cases actually passed against the final implementation in the required browser projects.

An inventory count does not prove behaviour. Test count, code coverage and a green build do not prove that no capability was omitted.

## Required ledgers

The orchestrator maintains:

- `implementation/source-mapping.json`: source records, Keel mapping, classification and disposition.
- `implementation/requirements.json`: requirement IDs, family, source, inputs, expected observations, cases and browser requirements.
- `implementation/decisions.json`: chosen policy, source difference, rationale, authority and affected requirements.
- `implementation/status.json`: dispatch lifecycle, ownership, hashes and commit evidence.
- `implementation/verification.json`: actual test results and final-tree verification.

Use the supplied templates and extend them without losing fields. Keep the manifests machine-readable. Never initialise a result to passed before execution.

## Coverage dimensions

For each applicable family, enumerate:

- Native/custom variants; required, optional and repeated parts; valid nesting and missing/duplicate parts.
- Every documented finite option value and default, including controlled/uncontrolled channels and nullable/empty values.
- Each observable state and projection, each legal transition, each deliberately ignored or rejected event and each effect lifetime.
- Keyboard entry/exit, arrows, Home/End/Page keys, Enter/Space/Escape/Tab, relevant modifiers, repeat and composition.
- Pointer/touch press, cancellation, drag boundaries, capture loss, scrolling and mixed-input behaviour.
- Focus entry, movement, containment, removal recovery, native dismissal and conditional restoration.
- Form names/values, repeated entries, validation modes, disabled fields/fieldsets, reset and restoration.
- Dynamic insertion/removal/reordering, stable keys, sections, filtering, unavailable values and virtualisation.
- Async success/error/cancellation, superseded results, late completion and retained/stale data.
- Locale, RTL, supported number/date/calendar/time-zone boundaries and meaningful parsing failures.
- Attachment before/after children, properties before upgrade, explicit refresh, disconnect/reconnect, adoption and destroyed handles.
- Resource cleanup, nested instance isolation, host-write preservation and absence of duplicate events/listeners.

Cover relevant interactions, such as disabled plus pending, controlled value plus removed item, multiple selection plus keyboard range, or reopen during delayed close. Do not generate an unbounded Cartesian product or claim that every possible input string/event sequence has been exhausted. Use equivalence classes, boundaries and deterministic generated event sequences with invariants for unbounded spaces.

## Browser evidence

Require Chromium, Firefox and WebKit for the automated conformance suite. Test real native semantics and real DOM/custom elements. Synthetic IME, drag transfer, visibility and assistive-technology observations must be labelled as simulations when trusted platform input is unavailable. They do not establish physical-device or screen-reader behaviour.

No required `skip`, `fixme` or permanently expected failure counts as conformance. An unsupported browser feature produces an explicit capability gap. Do not treat an environmental failure as a passing component result.

Run one spec file per family. Keep cross-component scenarios in the dependent/owning family's file and map each shared requirement once. Foundation tests can exist separately because they validate shared infrastructure, not a second component implementation.

Run the suite against the final integrated commit. Preserve test reports and traces on failures. Record browser/tool versions and commands. A worker's success on an earlier base is provisional.

## Decisions and gaps

Use explicit statuses:

| Status | Meaning | Can support the final equivalence claim? |
| --- | --- | --- |
| `implemented` | Capability exists but required evidence may still be incomplete. | Only after verification. |
| `verified` | Required cases passed on the final tree. | Yes, for the stated evidence boundary. |
| `native-equivalent` | Native HTML supplies the required behaviour and integration tests passed. | Yes. |
| `integration-deferred` | React-specific API without a missing underlying component capability. | Yes for the DOM scope. |
| `appearance-deferred` | Theme/visual input outside this unstyled phase. | Yes for behavioural scope, not visual parity. |
| `compatibility-difference` | A specific, authorised Keel rule differs from the source. | Only with an explicitly qualified claim. |
| `blocked` | Required implementation or evidence is unavailable. | No. |
| `unmapped` | Source member has not been reconciled. | No. |

A worker cannot approve its own semantic omission. The orchestrator can select routine implementation details within the agreed architecture. A new decision that removes a required capability remains visible and cannot be described as existing user approval.

The native visibility policy, manual Tabs default and toast queue policy must remain explicit differences where source semantics differ. Do not erase them by changing the meaning of equivalent.

## Final gate

Declare the component implementation complete only when:

1. Every family, owned part and relevant shared capability has a final disposition.
2. Every required mapping is concrete; no unresolved contract placeholders remain.
3. Every adopted requirement has actual passing evidence in its required projects.
4. Required geometry, lifecycle, form and composition cases have not been replaced by weaker assertions.
5. No skipped required cases, hidden stubs, unfinished branches or worker-local shared implementations remain.
6. The final integration tree passes the component suite and repository-required gates.
7. Production package entrypoints retain registration and do not pull React or stylesheets into the DOM-only graph.
8. Package documentation, tested examples, skills and migration notes agree with the implementation.

State the remaining assurance boundary: unstyled browser tests do not establish theme compatibility, contrast, every physical input path or every assistive-technology pairing. Those limitations do not excuse missing automated behaviour that this phase can and must verify.
