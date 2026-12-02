# Compile a component contract before dispatch

The per-family briefs provide the required behaviour, ownership and acceptance cases. The source catalogue provides the exact source API. The orchestrator combines them with the actual repository into a frozen implementation contract. This is required preparation, not a worker's discretionary design task.

## Evidence boundary

Use `reference/react-aria-audit.md` and `reference/api-catalogue.json`, pinned to Adobe commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Read the exact declaration as well as expanded members: a flattened union or inherited-member list alone does not express every type constraint. Follow source links for behaviour and defaults that declarations do not establish.

The source record describes React Aria. The Keel mapping selects the corresponding DOM/property/event contract. Keep both columns. Never rename or remove the source record to make a gap disappear.

## Compilation procedure

1. **Identify the family and parts.** Use the manifest's source symbols and owned parts as seeds. Include related state/render-prop types, public nested parts and behaviour hooks used by the family. Reconcile unassigned runtime exports with the family inventory. Providers and utilities can be shared infrastructure rather than components.
2. **Expand the public contract.** Read declared and inherited fields, generic parameters, unions, callable signatures, class methods, selectors, defaults, deprecated members and public import paths. Exclude private implementation fields from the public promise. Protected extension points need their own disposition.
3. **Classify each source member.** Use `behaviour`, `native-platform`, `host-rendering`, `framework-integration`, `appearance`, `compatibility` or `internal-extension`. Explain classifications that remove a public counterpart. For example, React `ref` is integration, but the ability to direct focus may remain a required capability.
4. **Map to Keel.** Specify the exact option/property/attribute/event/command or native markup. Give its type, default, allowed range, null/undefined meaning, initial value, update semantics, owner, serialisation and form role. Map related callbacks and state readouts together.
5. **Choose anatomy.** Provide complete usable markup, required/optional/repeated parts, exact selectors, nesting exclusions, generated-content ownership and accessible relationships. Include a plain-JavaScript host example for structured values and dynamic view rendering.
6. **Write the machine.** List states, data, events, guards, effects, cleanup and ignored/rejected events. Give a transition table, including lifecycle and options changes. Describe inter-machine messages when several flat owners are required.
7. **Enumerate the test matrix.** Turn every adopted behaviour, state and variant into requirement IDs, then named browser cases. Include meaningful interactions between dimensions and value boundaries. Machine state/transition coverage supplements observable browser assertions; it does not replace them.
8. **Resolve differences.** An existing Keel decision remains visible as a compatibility difference. A new proposal is not approved by appearing in a brief. Resolve choices within the user's architecture centrally; record any change to behavioural guarantees and the authority for it.
9. **Freeze and dispatch.** Remove undefined selectors, defaults, event names, placeholder types and outstanding ownership decisions. Set paths and dependency versions. Hash the resolved contract and the shared rules, then issue the worker packet.

## Required mapping table

| Source symbol/member | Source behaviour/default | Classification | Keel surface and type | Ownership/update/reflection | Requirements | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| Exact source reference | Exact or explicitly unspecified | One classification | Concrete name or native contract | Explicit rule | Stable IDs | Implement / native equivalent / integration deferred / appearance deferred / compatibility difference / blocked |

The table is complete when every relevant public member has a row or is included in a clearly enumerated native-attribute group. "Supports normal props" is not enough. Native attribute groups must name the allowed set and exceptions, such as wrapper versus actual input attributes.

Do not mechanically reproduce every React callback name as a custom event. Preserve the behavioural guarantee and use the shared Keel event conventions. Do not map a rich value to a JSON attribute merely because attributes are easy to inspect.

## Exact policy choices already selected

- Five native-first implementation levels; all added JavaScript interactions use small flat machines.
- Canonical controller plus light-DOM binding/element adapter; no new React layer in this phase.
- Complete `.options` snapshots and the existing attach/update/refresh/destroy ownership rules.
- `checked/defaultChecked` for Checkbox/Switch; `selected/defaultSelected` for ToggleButton; native submitted strings remain separate.
- Exact `data-ui-ready="true|false"` serialisation on enhanced roots; the agreed activity/result/token vocabulary is unchanged.
- Host-rendered descriptors use `{view, revision, reason}` and `refresh({viewRevision})` acknowledgement.
- Native actual visibility remains authoritative; host intent and browser dismissal must be reconciled explicitly.
- Keel Tabs retain manual activation by default, with automatic activation implemented explicitly. Record the default difference from RAC.
- Existing Keel toast queue/default policies remain the starting policy; implement the source capabilities and record differences rather than silently swapping defaults.

These choices govern implementation; they do not establish that a source behaviour with different semantics is identical.

## Unassigned exports and shared parts

The 55 family navigation entries are not the entire public surface. Before dispatch completes, reconcile parts such as Dialog, Label, Text, Heading, Header, Keyboard, Input, TextArea, FieldError, collection sections, shared selection indicators and renderer/layout classes. Give each a named owner, native representation or integration-only classification. A runtime export cannot disappear merely because it has no navigation page.

The manifest's owned-parts lists are seeds for this reconciliation. Shared functionality is assigned to one foundation owner or one family, then consumed through its interface. Review any two families claiming the same part.

## Contract change control

When implementation reveals a genuine missing rule, the worker returns a contract issue containing the source evidence, exact ambiguity and affected requirement IDs. The orchestrator updates the canonical contract, increments its revision, records the reason and reissues affected assignments. Do not let implementation and tests privately agree on an easier rule.

Invalidate results produced under the superseded rule. Unaffected evidence may be retained when its dependency/contract hashes prove that its inputs have not changed.
