# Shared Keel component implementation rules

Version: 1.0. These rules apply to the orchestrator and every component worker. They preserve the decisions made for the Keel redesign and select the common implementation policies needed for parallel work. Source facts, existing Keel decisions and new implementation policies remain distinguishable in the parity ledger.

## 1. Scope and boundaries

The target is the component behaviour represented by the pinned React Aria audit. Preserve Keel's CSS, tokens and external styling hooks. Rebuild the DOM behaviour where needed. New public React hooks and framework-specific APIs are outside this phase; framework-independent capabilities needed by components are inside it.

Use plain HTML and browser JavaScript for consumption and Playwright fixtures. Keel's implementation may remain TypeScript and compile to JavaScript through the existing toolchain. No JSX, React runtime, React renderer, React Aria hook implementation or application Redux store belongs in the tested component graph. Framework-independent internationalisation or geometry utilities may be reused after the orchestrator records their version, licence, import graph and size impact.

Application data and business operations remain host-owned. A component may request a selection or action; it does not decide the application's routing, persistence, deletion or fetching policy. Explicitly assigned local value and interaction state may be component-owned.

### No appearance work

Do not import or write Keel CSS, resets, themes, fonts, decorative styles or visual variants in this phase. Do not use stylesheets or fixture-authored inline styles to make a test pass. Browser user-agent styles remain enabled.

Functional geometry already forms part of the agreed controller boundary: popup coordinates, constrained dimensions, slider positions and virtual-item offsets may be written by the implementation only when the frozen family contract lists their owner and exact style properties. These are tested mechanics, not permission to add appearance. Each such write must be audited by the harness. Prefer native element dimensions and semantic attributes where they suffice. A colour gradient, decorative animation, tone or density preview is appearance work and stays out of this phase.

If a required geometry behaviour cannot be tested without additional authored layout, record that specific evidence gap. Do not silently add fixture CSS or count a keyboard-only test as pointer-geometry conformance. The full-equivalence claim remains unavailable until required evidence exists. This boundary is explicit because an unstyled semantic suite cannot establish visual rendering equivalence.

## 2. Native-first implementation hierarchy

| Level | Rule | Examples |
| --- | --- | --- |
| 1 Native primitive | Use one native element when it supplies the complete required contract. | Button, link, input, textarea, progress, meter. |
| 2 Declarative composition | Compose native elements and semantic relationships without additional interaction code. | Labelled field, breadcrumbs, static table, simple disclosure. |
| 3 Native enhancement | Retain native semantics and add a bounded controller for the missing capability. | Pending action, search clear behaviour, native overlay coordination. |
| 4 Composite interaction | Coordinate several parts under one family contract and shared services. | Menu, combobox, tabs, calendar, multi-thumb slider. |
| 5 Specialist renderer | Define an explicit rendering or document owner where node creation/recycling/editing is required. | Virtualizer and TokenField. |

Choose the lowest level meeting the actual contract. A simple native variant does not discharge the richer variant's requirements. Native and composite variants must have separately stated capabilities and tests.

Do not manufacture custom elements for every React export. Static parts may be ordinary HTML. Value providers may be explicit controllers with no mandatory wrapper. A component family owns its named parts; the manifest assigns shared parts once.

## 3. One canonical implementation

A scripted family consists of a behavioural contract, canonical controller, DOM binding and thin custom-element lifecycle adapter. Direct attachment and any later framework adapter use the same controller. Do not independently implement keyboard navigation, validation, selection or dismissal in the element class.

Light DOM is the default. Preserve native labels, IDs, form participation, inherited tokens and consumer selectors. Shadow DOM requires a recorded, concrete boundary decision and corresponding semantics/testing; it is not a worker's default.

Ordinary controllers do not render, clone, portal, reorder or replace host-owned children. The host owns markup, content, stable item identities and data. The controller owns only the attributes, text/value fields, focus and functional geometry listed in its frozen contract. `fixture.innerHTML` is a test operation, not permission for the component to replace its host's DOM.

A specialised renderer has a separate explicit owner for generated/recycled nodes. Document which nodes it may create or remove, how semantic identity survives recycling and how the host supplies content. It must not take ownership of unrelated host descendants.

### Host-rendered views

Where a calendar, segmented field or collection needs a dynamic view, expose a read-only descriptor with stable keys and a monotonically increasing view revision within the live owner. Define the exact descriptor per family. The selected Keel protocol is a non-cancelable, bubbling, composed `ui-view-change` notification with `{view, revision, reason}`. The host renders the descriptor into its owned parts using plain JavaScript, then calls `refresh({viewRevision: revision})` on the handle or element. No-argument `refresh()` reconciles ordinary DOM changes but does not acknowledge a pending descriptor render.

Do not commit focus or active-descendant references to missing nodes. Ignore an obsolete view acknowledgement. The controller may write explicitly owned value text without creating nodes. Any opt-in generated-parts implementation must be a separately documented renderer, not an undeclared expansion of the ordinary controller.

## 4. Mandatory flat state machines

Every added JavaScript interaction and lifecycle must be governed by the shared small flat machine format. This is a user requirement. Do not introduce XState, nested statecharts, a large actor framework or independent flags that bypass the machine.

Represent modes, context, events, guards, transitions, effects and ignored/rejected inputs explicitly. Pure parsing, formatting, sorting and geometry calculations remain ordinary functions. Native browser state remains the authority for native behaviour; observe it instead of reimplementing it with a competing state variable.

Each independently owned lifecycle may use its own flat machine. Coordinate through explicit messages. Do not enumerate a Cartesian product of unrelated query, popup, gesture and validation modes in one giant state list.

The minimum machine contract is:

```text
transition(snapshot, event) -> {
  nextSnapshot,
  effects,
  disposition: accepted | ignored(reason) | rejected(reason)
}
```

Guards and transitions are deterministic and synchronous. They perform no DOM writes or I/O. The owner commits the snapshot, projects owned state and executes effects through the common runner. Effects report observations or results as events. Define effect ordering, including when native state must first be observed before an outcome can be projected.

Use one serial dispatch queue per owner. Reentrant host callbacks, DOM events and option updates enqueue work; they cannot overwrite a newer state from an obsolete stack frame. Drain the queue before the outermost synchronous command returns. Document any operation that necessarily settles asynchronously.

Every timer, animation frame, listener, observer, request, pointer capture and subscription has an owner and cleanup path. Assign attachment and operation generations. A callback must match both the relevant generation and legal phase before it can commit. Dispose of late-acquired resources even when their result is ignored.

The transition table covers initialization, options changes, refresh, native observations, user input, cancellation, failure, replacement, timeout where relevant, disconnect and destroy. State names alone are not evidence of a machine; all state-changing paths must enter the transition authority.

## 5. Attachment and ownership

Retain the canonical direct handle shape: `update(completeOptions)`, `refresh()` and idempotent `destroy()`. Family-specific commands are explicitly documented. A refresh acknowledgement may extend the call shape for a view-owning family; it must remain compatible with ordinary no-argument refresh.

- Direct attachment requires a connected, complete root and rejects a duplicate attachment of the same behaviour.
- Updates replace the complete option snapshot. Omitted options revert according to their documented defaults rather than retaining stale configuration.
- Destroy releases owned resources and prevents old handles or completions from mutating a replacement attachment.
- Restore an attribute, property or style only if its current value still equals the controller's last write. Preserve a later host write.
- Preserve the original value, presence and priority where relevant. Restoration is not blindly removing every managed attribute.
- Required structural part replacement follows the documented detach/reattach path. Dynamic items may update in place followed by refresh.
- Use `data-ui-root` as the instance boundary. Exclude nested roots and canonical nested `ui-*` elements from ancestor part queries. A family can explicitly bind another component through its public API.
- IDs and keys are stable and unique in the relevant scope. Array positions are not identity. Define duplicate, missing and removed identities as explicit invalid-input cases.

Document services are keyed by `Document` or equivalent scope with explicit acquisition/release. Avoid application-wide mutable singletons. Adoption into another document releases old-document resources before acquiring new ones.

## 6. Custom-element lifecycle

Element modules are explicit browser-only registration entrypoints. Export the class and register the documented tag once. Re-importing the same module is safe. A conflicting implementation for an existing tag must fail clearly; do not silently use whichever implementation registered first. Preserve tree-shaking correctness through package side-effect metadata.

Behaviour modules remain safe to import without a browser; avoid top-level `window`, `document`, `HTMLElement` or registration in those modules. A later React adapter must not accidentally register elements.

Recover properties assigned before upgrade. Wait for complete required parts before attachment. Project `data-ui-ready="false"` while a scripted root is waiting, and `"true"` only after a successful initial reconciliation. Do not disable otherwise usable native descendants merely because the wrapper has not upgraded.

`.options` supplies the complete typed controller options excluding notification callbacks replaced by DOM events. Pure validators, formatters and explicitly defined host services remain legal function-valued options. Do not blanket-serialise functions or structured values into attributes.

On first attachment, an explicitly supplied options field takes precedence over its scalar attribute, which takes precedence over the default. Subsequent scalar attribute changes update that field through the same state owner. Later `.options` assignment supplies a new complete snapshot. Distinguish absent attributes from empty values; native boolean attributes use presence semantics, so `disabled="false"` is still present.

A scoped MutationObserver batches relevant child, label, identity and native-disabled changes. Do not observe the controller's own ARIA, public-state or geometry writes in a feedback loop. Route reconciliation through the lifecycle machine.

Disconnect destroys the active attachment. Reconnect preserves only the semantic uncontrolled values declared by the family and resets transient gestures, timers, popup visibility and resource generations. Toast viewport reconnect creates the specified fresh queue owner. Removal while active must not transfer stale work to a later instance with the same ID.

## 7. Values, requests and events

State ownership is separate for each value channel: selection, query, expansion, focus date, range draft, sort descriptor and open intent may have different owners. Define each independently.

A supplied controlled field has a value other than `undefined`; `null` is a controlled empty value only where that channel's type permits it. `undefined` selects uncontrolled mode at first attachment. Defaults initialise/reset uncontrolled values. Do not switch ownership mode during an attachment unless an explicitly designed migration contract exists.

For Checkbox and Switch, use `checked/defaultChecked` for the boolean channel and keep native `value` for the submitted string. For ToggleButton, use `selected/defaultSelected` for persistent selection. Do not confuse transient press with selection. Other canonical value keys are specified in each family contract.

Controlled interaction emits a request and waits for a host-supplied accepted snapshot. It does not optimistically change committed state. No timeout transfers ownership. An unchanged/refused host value remains unchanged. Uncontrolled interaction may commit after a cancelable request is not cancelled.

Keep the existing event vocabulary where it applies:

| Event | Contract |
| --- | --- |
| `ui-value-request` | Cancelable request with typed `{value, reason, originalEvent?}` and any declared family fields. |
| `ui-input-request` | Cancelable query/edit request; separate from committed selection. |
| `ui-open-change` | Non-cancelable observation of actual visibility, `{open}`. |
| `ui-action` | A single enabled action with stable identity. |
| `ui-toast-change` | Read-only queue/viewport snapshot under the toast contract. |
| `ui-view-change` | Read-only host-rendering descriptor and revision. |

Custom events bubble and are composed. Specify cancellation, ordering, reasons, payload types and whether a native input/change event also occurs. Emit one request for each eligible user action even when the host subsequently refuses it. A committed-change notification, where declared, occurs only after a real accepted change. Neither notification may be duplicated by overlapping native and synthetic paths. `update()` does not emit a user-change request. Native form reset and declared programmatic commands have their own documented event policy.

`preventDefault()` can reject an uncontrolled request. In controlled mode it does not replace the host's ownership protocol. A synchronous host update during a request invalidates any obsolete pending commit. Use generations/revisions and queued transitions to preserve that rule.

The orchestrator registers additional family events and state metadata centrally before dispatch. Workers cannot invent incompatible names for the same capability.

## 8. Native visibility and focus

Native dialog/popover actual visibility is authoritative. Observe native `toggle`, `close`, `cancel`, removal and platform dismissal as relevant. Do not maintain a logical `open` flag that contradicts the element. Use `showModal`, `close`, `showPopover` and `hidePopover` where those are the selected primitives. Do not simulate modality with an `open` attribute alone.

Host intent and actual visibility are different channels. If an upstream family permits controlled open state, specify the Keel request/acceptance mapping and the outcome of native dismissal. Stale host intent must not reopen a dismissed surface automatically. The existing native-authority decision is not evidence that fully vetoable upstream controlled openness has been reproduced; record the exact difference and tests.

Use native focus behaviour where sufficient. Otherwise select roving tabindex, active descendants or a specific scope in the family contract. Do not add a second focus trap around an adequate native modal dialog.

Restore focus only when the closing interaction still owns it and the target is connected and usable. Outside-pointer dismissal must preserve the destination's focus. Closing a child overlay must not close its parent. Preserve text editing shortcuts and IME composition. Test logical directions in RTL and actual focus after dynamic removal.

Native top-layer promotion preserves DOM ancestry. Portalling does not. Ordinary controllers do not portal; a separately authorised rendering boundary must retain naming, ownership and inherited styling explicitly.

## 9. Forms and availability

Use native descendants for form participation when they satisfy the contract. Use form-associated custom elements only for a concrete requirement. Never submit both a hidden input and ElementInternals value for the same channel.

Specify exact submitted names and encodings, empty/unchecked behaviour, repeated entries, disabled fields, required constraints, custom validity, external form association, reset and restoration. Test real `FormData(form)` and validity, not only projected attributes. Cover disabled fieldsets, including the first-legend exception where relevant.

Disabled, read-only, pending, invalid and operation error have separate meanings. Pending actions can remain focusable while activation is suppressed. Read-only controls retain inspection and focus where the pattern requires it. Invalid concerns the field's value; an asynchronous operation can fail while that value remains valid.

Native validation and ARIA reporting are separate supported modes where the source offers both. Define when errors become visible, how server errors clear and which owner validates. Async validation uses explicit generations and cancellation; a synchronous validator is not an implicit job runner.

## 10. Common public DOM state

These attributes are read-only projections. They are not commands, application storage or substitutes for native/ARIA semantics.

| Attribute | Values | Rule |
| --- | --- | --- |
| `data-ui-ready` | `true`, `false` | Explicit strings on enhanced roots. Omit for pure native/declarative components. Loading data does not itself make attachment unready. |
| `data-ui-activity` | `idle`, `loading`, `working` | No current operation, obtaining data, or carrying out an action. |
| `data-ui-result` | `none`, `success`, `error`, `cancelled` | Outcome of the relevant owned operation, distinct from activity. |
| `data-ui-state` | Space-separated tokens below | Coexisting semantic/interaction conditions on their declared subject. |

Allowed common tokens are `disabled readonly invalid empty stale open expanded selected checked mixed pressed highlighted current dirty touched`.

- Use exact selectors for readiness/activity/result and token selectors for state.
- State the subject and owner of each token. Item selection belongs on the item; group validity belongs on the group.
- `empty` has a family-specific definition. Numeric zero is not empty by default.
- `mixed` is checkbox presentation with its own contract; it does not imply automatic three-state cycling.
- `selected` is persistent selection; `pressed` is the transient press interaction.
- `open` describes actual visibility; `expanded` describes the expansion relationship.
- `dirty` compares with a defined baseline; `touched` has a defined interaction threshold.
- `current` must identify its meaning, such as page or date, with the appropriate semantic attribute.
- A new operation resets its own result to `none`; its terminal result remains until the declared reset or next operation. Do not clear unrelated results during rendering.

Use browser pseudo-classes for actual hover and focus when they suffice. Do not invent mutable duplicates of browser focus. A composite may project logical highlight while DOM focus stays on its input.

Transition, placement, dragging, drop-target, resizing and range-endpoint metadata are family extensions, not additions silently made to the common token list. The orchestrator must define their names, owners and semantics centrally. Existing CSS-facing aliases may remain as derived compatibility outputs; they cannot become separate state owners.

## 11. Evidence and completion

The component contract defines finite variants, legal states/transitions, meaningful invalid inputs, value boundaries and interaction combinations. Test every such requirement. Unbounded values and arbitrary user event sequences cannot be literally enumerated; use equivalence partitions, boundary cases and generated event sequences with invariant checks, and state that coverage boundary honestly.

Real browser tests establish the asserted browser behaviours. DOM/ARIA assertions and automated accessibility scans do not prove all assistive-technology behaviour. Appearance, physical devices and manual assistive-technology checks are separate evidence categories.

A worker is finished when its implementation and evidence satisfy its frozen assignment. A family is verified only after integration and the required browser checks. The entire system is complete only under the gate in `parity-and-completion.md`.

## Sources

- [Keel contract baseline](https://github.com/andyjessop/keel/blob/a2a17abf95178bb66005af7aff0c0b269c7555d0/packages/design-system/docs/contracts.md).
- [Keel package overview](https://github.com/andyjessop/keel/blob/a2a17abf95178bb66005af7aff0c0b269c7555d0/packages/design-system/README.md).
- The pinned source links and evidence labels in [the complete audit](../reference/react-aria-audit.md).
