# Component contract template

Complete this template before dispatch. Replace every placeholder with a concrete value or an explicit, justified not-applicable disposition. Preserve all requirement IDs from the family brief and add IDs for newly resolved source requirements.

## Identity and authority

- Family ID, public name and owned parts.
- Contract revision/hash and shared-rules hash.
- Target repository base commit and pinned Adobe source commit.
- Source symbols, exact source links and audit sections.
- Dependencies, public APIs and integrated dependency commit.
- Implementation level for each supported variant.

## Public anatomy

Provide complete native/element markup and plain-JavaScript initialisation. Specify tag names, module imports, selectors, required/optional/repeated parts, stable identities, nested component boundaries and what happens with missing/duplicate parts.

For dynamic views, define the descriptor schema, view revision, rendering notification, exact host-owned content and `refresh({viewRevision})` acknowledgement. Provide a usable host rendering example.

## API mapping

| Source member | Keel surface | Type and allowed values | Default | Initial/update/reset semantics | Owner and reflection | Requirement IDs |
| --- | --- | --- | --- | --- | --- | --- |

Include inherited attributes and behavioural options, commands, events, values, selectors, state readouts and relevant renderer APIs. Put appearance/React-only exclusions in the source mapping with a reason. Specify invalid types/ranges and nullable/undefined semantics.

## Value channels and form contract

| Channel | Controlled input | Uncontrolled default | Request event | Accepted update | Reset | Submission |
| --- | --- | --- | --- | --- | --- | --- |

Specify edit buffer versus committed value, query versus selection, draft versus committed range, focus versus selection and open intent versus actual visibility where relevant. Define every submission entry and empty/disabled case.

## DOM ownership and semantics

| Element/part | Host-owned fields | Controller-owned fields | Native authority | Restore rule |
| --- | --- | --- | --- | --- |

State roles, accessible names, descriptions, error references, focus model and keyboard/pointer/touch rules. List owned functional style properties explicitly; no appearance writes are allowed.

## State machines

For each independent flat owner, list states, context, events, generations, invariants and owned resources.

| State | Event | Guard | Next state | Context change | Effect/cleanup | Disposition |
| --- | --- | --- | --- | --- | --- | --- |

Include initialization, updates, refresh, native events, cancellation, failures, destroy and reconnect. State effect ordering and reentrant request handling. Explain which native state is observed rather than duplicated.

## Public projections

| Subject | Projection | Meaning | Source of truth | Semantic/native counterpart |
| --- | --- | --- | --- | --- |

Include readiness/activity/result and applicable common tokens. Register any extension metadata centrally. Identify required compatibility aliases for the preserved CSS.

## Acceptance matrix

| Requirement ID | Source/rationale | Variant/state/transition | Setup and input | Observable result | Browser projects | Case title |
| --- | --- | --- | --- | --- | --- | --- |

Enumerate every finite supported variant/state, meaningful invalid case and value boundary. Include relevant dimension interactions, both competing event orders, dynamic mutation, controlled refusal, real form results, detach/reconnect, stale effects and resource release. Label simulations and manual evidence separately.

## Assignment boundary

- Allowed files and forbidden shared files.
- One component browser test filename.
- Expected targeted test commands and browser projects.
- Required documentation and evidence outputs.
- Exact blocked dependencies or contract issues; there must be none affecting the assigned implementation when dispatch occurs.

## Differences and approval

List source differences, native equivalents, appearance/React exclusions and any proposed deviation. Include authority and affected cases. A new omission cannot be silently labelled approved. Set `contract-ready` only after the orchestrator has resolved the complete assignment.
