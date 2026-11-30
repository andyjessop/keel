# React Aria audit for Keel

## Purpose and conclusion

React Aria provides the behavioural baseline for the next Keel component system. This audit records its component families, public interfaces, interaction rules, state models, composition parts and supporting hooks. It translates those findings into requirements for Keel without adopting React as the owner of the component system.

Keep Keel's CSS and token architecture. Preserve native HTML where it meets the required contract. Put every additional JavaScript interaction under an explicit state machine, with one controller owning each interaction and adapters connecting it to the DOM, custom elements or React. A React hook is evidence of a capability. It is not, by itself, a reason to introduce a custom element.

The audit has two layers. The chapters explain behaviour and implementation consequences. The embedded API catalogue records the named public exports, inherited properties, signatures, return fields, defaults documented in source, selectors and source locations. Read them together: a list of properties does not describe keyboard behaviour, and a behavioural summary does not replace the exact types.

The source inventory is bounded and reproducible. The behavioural findings are a review of documentation, implementation and selected tests. They are not the results of running React Aria or a new Keel implementation through a browser and assistive technology test matrix.

## Evidence and version boundary

Audit date: 29 November 2026. Adobe source commit: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`, committed on 25 November 2026. The package versions below are the versions declared by that source snapshot. They are not a claim about the latest npm release.

| Source | Pinned boundary | Use in this audit |
| --- | --- | --- |
| React Aria Components | `react-aria-components` 1.22.1 | Public component, part, context, utility and type exports |
| React Aria | `react-aria` 3.53.1 | Behaviour hooks, accessibility, interactions and DOM infrastructure |
| React Stately | `react-stately` 3.51.0 | Value, collection, selection and operation state contracts |
| Shared types | `@react-types/shared` 3.37.0 | Inherited interaction, form, collection and DOM contracts |
| Internationalised date | `@internationalized/date` 3.12.4 | Calendar, date, time and time zone value model |
| Current documentation | Retrieved on 29 November 2026 | Explanations, anatomy, examples and release history |
| Keel design system | `a2a17abf95178bb66005af7aff0c0b269c7555d0` | Existing attachment, ownership, native HTML and CSS boundaries |

Sources: [Adobe source snapshot](https://github.com/adobe/react-spectrum/tree/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2), [React Aria Components manifest](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/package.json), [React Aria manifest](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/package.json), [React Stately manifest](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/package.json), [Keel contracts](https://github.com/andyjessop/keel/blob/a2a17abf95178bb66005af7aff0c0b269c7555d0/packages/design-system/docs/contracts.md).

The documentation release index lists React Aria Components 1.22.0, dated 8 October 2026, as its latest feature release at retrieval. The source snapshot contains subsequent changes. A published implementation target must select a release or commit explicitly; it must not combine an older installed package with current website examples by assumption. [Release record](https://react-aria.adobe.com/releases/v1-22-0).

Use the following evidence labels throughout the audit. **Source** means the pinned public declarations or implementation were inspected. **Documented** means the official guide describes the contract. **Keel requirement** means a requirement derived from the agreed architecture. **Proposal** means a design choice awaiting adoption. **Verification required** means behaviour needs a runnable implementation or device test before conformance can be claimed.

### Documentation discrepancies

The current generated API tables cannot be treated as an authoritative schema. Several pages contain declarations belonging to similarly named Spectrum components, omit unstable types, or retain unresolved documentation placeholders. The source catalogue resolves exports and inherited properties from the pinned TypeScript declarations instead.

| Location | Finding | Audit treatment |
| --- | --- | --- |
| CheckboxGroup documentation | The API table includes Spectrum presentation properties such as `isEmphasized`, `labelAlign` and `necessityIndicator` | Use the exported RAC `CheckboxGroupProps`; its anatomy supplies label and description parts |
| TimeField documentation | The generated table includes Spectrum `size`, `styles` and `UNSAFE_*` presentation fields | Use RAC `TimeFieldProps` and inherited Aria/Stately types |
| DateRangePicker documentation | Calendar configuration appears at the picker level in the generated table | Attribute `commitBehavior` to the nested RangeCalendar contract unless the picker source exports it |
| RangeCalendar documentation | Spectrum `visibleMonths` and presentation fields appear in the generated table | Use RAC `visibleDuration` and the pinned public declaration |
| useKeyboard documentation | A generated table resolves to the `Keyboard` display component rather than the interaction hook | Use the hook's `KeyboardProps`, including shortcuts, repeat and composition policies |
| TooltipTrigger and Toast documentation | Some generated API tables are empty or contain placeholders | Inspect the exported interfaces and unstable aliases directly |

These are documentation extraction findings. They do not demonstrate runtime defects. A source-only member can also be an implementation detail rather than a supported export. The catalogue therefore starts from public entrypoints, follows their declarations, and records private files only when a public declaration depends on them.

## Family inventory

The current documentation navigation contains the following 55 families. The proposed starting level is conditional on the capability required. Public parts, providers, utility functions and layout classes are counted separately in the source catalogue. [Documentation navigation](https://react-aria.adobe.com/getting-started).

| Family | Keel level or form | Capability boundary |
| --- | --- | --- |
| [Autocomplete](https://react-aria.adobe.com/Autocomplete) | 4 | Filtering coordination without prescribing one popup pattern |
| [Breadcrumbs](https://react-aria.adobe.com/Breadcrumbs) | 2 | Current-location semantics and ordinary links |
| [Button](https://react-aria.adobe.com/Button) | 1 or 3 | Normalised press and host-owned pending operations |
| [Calendar](https://react-aria.adobe.com/Calendar) | 4 | Single or multiple dates and calendar navigation |
| [Checkbox](https://react-aria.adobe.com/Checkbox) | 1 to 3 | Mixed presentation and separate field and control parts |
| [CheckboxGroup](https://react-aria.adobe.com/CheckboxGroup) | 2 or 3 | Group value and nonempty required selection |
| [ColorArea](https://react-aria.adobe.com/ColorArea) | 4 | Two-channel geometry and adjustment |
| [ColorField](https://react-aria.adobe.com/ColorField) | 3 or 4 | Hexadecimal or channel editing and commit |
| [ColorPicker](https://react-aria.adobe.com/ColorPicker) | Value owner | Shared colour synchronisation with no mandatory root element |
| [ColorSlider](https://react-aria.adobe.com/ColorSlider) | 4 | One-channel geometry and adjustment |
| [ColorSwatch](https://react-aria.adobe.com/ColorSwatch) | 1 or 2 | Colour display and accessible naming |
| [ColorSwatchPicker](https://react-aria.adobe.com/ColorSwatchPicker) | 4 | Colour collection and selection |
| [ColorWheel](https://react-aria.adobe.com/ColorWheel) | 4 | Hue geometry and adjustment |
| [ComboBox](https://react-aria.adobe.com/ComboBox) | 4 | Independent query and selected values with popup navigation |
| [DateField](https://react-aria.adobe.com/DateField) | 4 | Segmented date editing and explicit date types |
| [DatePicker](https://react-aria.adobe.com/DatePicker) | 4 | Field calendar and popup coordination |
| [DateRangePicker](https://react-aria.adobe.com/DateRangePicker) | 4 | Paired date fields and range calendar |
| [Disclosure](https://react-aria.adobe.com/Disclosure) | 2 to 4 | Native disclosure or coordinated custom expansion |
| [DisclosureGroup](https://react-aria.adobe.com/DisclosureGroup) | 3 or 4 | Single or multiple expanded items |
| [DropZone](https://react-aria.adobe.com/DropZone) | 4 | Accessible drop and clipboard reception |
| [FileTrigger](https://react-aria.adobe.com/FileTrigger) | 3 | Native file chooser enhancement |
| [Form](https://react-aria.adobe.com/Form) | 2 or 3 | Submission validation and reset ownership |
| [GridList](https://react-aria.adobe.com/GridList) | 4 | Selection and navigation with interactive item content |
| [Group](https://react-aria.adobe.com/Group) | 2 or 3 | Semantic grouping and optional interaction observation |
| [Link](https://react-aria.adobe.com/Link) | 1 or 3 | Navigation and optional router integration |
| [ListBox](https://react-aria.adobe.com/ListBox) | 4 | Single or multiple selection with collection navigation |
| [Menu](https://react-aria.adobe.com/Menu) | 4 | Actions selection groups submenus and context triggers |
| [Meter](https://react-aria.adobe.com/Meter) | 1 | Named scalar measurement |
| [Modal](https://react-aria.adobe.com/Modal) | 3 or 4 | Modal overlay and Dialog parts |
| [NavigationTree](https://react-aria.adobe.com/NavigationTree) | 4 | Hierarchical current-route navigation |
| [NumberField](https://react-aria.adobe.com/NumberField) | 1 or 3 to 4 | Locale parsing edit buffer and commit policy |
| [Popover](https://react-aria.adobe.com/Popover) | 2 to 4 | Visibility placement and dismissal |
| [PreviewTrigger](https://react-aria.adobe.com/PreviewTrigger) | 4 | Interactive hover focus and long-press preview |
| [ProgressBar](https://react-aria.adobe.com/ProgressBar) | 1 | Determinate or indeterminate operation display |
| [RadioGroup](https://react-aria.adobe.com/RadioGroup) | 2 or 3 to 4 | Nullable single selection and group validation |
| [RangeCalendar](https://react-aria.adobe.com/RangeCalendar) | 4 | Draft range constraints and commit policy |
| [SearchField](https://react-aria.adobe.com/SearchField) | 3 | Query clear and submit behaviour |
| [Select](https://react-aria.adobe.com/Select) | 1 or 4 | Native simple case or custom single and multiple selection |
| [Separator](https://react-aria.adobe.com/Separator) | 1 | Orientation and semantic division |
| [Sheet](https://react-aria.adobe.com/Sheet) | 4 | Swipe snap stacking and overlay coordination |
| [Slider](https://react-aria.adobe.com/Slider) | 1 or 4 | Native scalar case or coordinated multiple thumbs |
| [Switch](https://react-aria.adobe.com/Switch) | 1 to 3 | Boolean switching and separated field parts |
| [Table](https://react-aria.adobe.com/Table) | 2 or 4 | Static data or interactive grid sorting resizing and hierarchy |
| [Tabs](https://react-aria.adobe.com/Tabs) | 4 | Focus activation and panel presence |
| [TagGroup](https://react-aria.adobe.com/TagGroup) | 4 | Focusable tags selection and removal |
| [TextField](https://react-aria.adobe.com/TextField) | 1 to 3 | Native editing with label validation and field state |
| [TimeField](https://react-aria.adobe.com/TimeField) | 4 | Segmented time editing |
| [Toast](https://react-aria.adobe.com/Toast) | Service and viewport | Queue admission timer pause and announcements |
| [ToggleButton](https://react-aria.adobe.com/ToggleButton) | 3 | Persistent selection separate from press |
| [ToggleButtonGroup](https://react-aria.adobe.com/ToggleButtonGroup) | 4 | Grouped selection and keyboard navigation |
| [TokenField](https://react-aria.adobe.com/TokenField) | 5 | Mixed text and token editor model |
| [Toolbar](https://react-aria.adobe.com/Toolbar) | 2 or 4 | Visual group or coordinated toolbar focus |
| [Tooltip](https://react-aria.adobe.com/Tooltip) | 3 or 4 | Text description with delay and dismissal |
| [Tree](https://react-aria.adobe.com/Tree) | 4 | Hierarchical expansion selection and actions |
| [Virtualizer](https://react-aria.adobe.com/Virtualizer) | 5 | Specialist layout and item rendering |

## Definitions

| Term | Definition | Example or boundary |
| --- | --- | --- |
| Component family | A user interaction or presentation pattern composed from one or more parts | Select includes a trigger, value display, popup, collection and options |
| Part | A named element or rendering boundary within a family | A slider thumb has different semantics from its track |
| Capability | A framework independent guarantee that an implementation can provide | Roving focus, range selection, outside dismissal or form reset |
| Behaviour | The rules that relate user input and observations to outcomes | Escape closes the active menu and restores focus when that interaction still owns it |
| Controller | The owner of one behavioural contract and its resources | A tooltip controller owns its delay timers, visibility decisions and subscriptions |
| State machine | A finite set of modes and explicit event transitions | A press can be idle, active inside, active outside or cancelled |
| State | A mode that changes which events or effects are valid | A detached controller cannot start a new pointer interaction |
| Context | Data carried alongside a machine state | The query string, selected keys, request generation or anchor element |
| Value | The semantic result presented or edited by a control | A date, a selected key, a boolean or a number |
| Configuration | An option that changes the rules or rendering contract | Selection mode, orientation, placement or minimum value |
| Derived state | A value computed from authoritative state and context | `isEmpty` derives from the relevant collection or value |
| State projection | A public representation of internal or host state | `data-ui-activity="loading"` and `aria-busy="true"` have different consumers |
| Event | An input to the controller or a notification from it | A key press, observed native toggle, selection request or completed fetch |
| Guard | A synchronous condition deciding whether a transition is valid | Reject a result whose generation differs from the current request |
| Effect | Work requested by a transition | Move focus, start a timer, measure a popup or invoke a host operation |
| Service | A capability shared across component instances | Document interaction modality, announcements or overlay coordination |
| Utility | A function without an owned interaction lifecycle | Parse a colour, compare strings or calculate a range |
| DOM adapter | The binding from browser observations to controller events and from state to DOM writes | Read native `toggle`; write owned ARIA attributes and position styles |
| Framework adapter | Integration with a host framework's rendering and lifecycle | Attach after a React commit and destroy on unmount |
| Custom element | A declarative HTML interface and lifecycle boundary | `ui-combobox` attaches the canonical combobox controller to its parts |
| Variant | A named choice of presentation or semantic configuration | Visual tone belongs to Keel CSS; single versus multiple selection changes behaviour |
| Conformance | Evidence that an implementation meets a specific requirement | A passing keyboard scenario is evidence for that scenario, not universal accessibility |

React Aria Components, React Aria hooks and React Stately occupy different layers. Components assemble accessible patterns and expose parts. Hooks bind interaction and accessibility behaviour to React. Stately manages values and collection state. The lower level packages contain reusable concepts, but their React hooks are still React APIs. Keel counterparts need their own lifecycle and DOM contracts. [Hooks guide](https://react-aria.adobe.com/hooks), [Components introduction](https://react-aria.adobe.com/getting-started).

## The Keel decision hierarchy

Choose the lowest level that satisfies the actual requirement. The same family can have different implementations at different levels when their capabilities are stated explicitly. A native select and a searchable combobox must not share a misleading promise of identical behaviour.

| Level | Use when | Representative examples | JavaScript and ownership |
| --- | --- | --- | --- |
| 1 Native primitive | One native element supplies the required semantics and behaviour | Button, anchor, input, textarea, checkbox, radio, select, progress, meter | The browser owns its native interaction. CSS supplies appearance |
| 2 Declarative composition | Native elements and declarative relationships supply the complete pattern | Field with label and help text, breadcrumbs, static table, details disclosure | No additional scripted behaviour is needed for this contract |
| 3 Native enhancement | Native semantics remain sufficient but a bounded capability needs script | Copy button, pending submit action, enhanced number field, native dialog coordination | One controller and explicit machine own the added interaction |
| 4 Composite interaction | Several elements need coordinated focus, values or commands | Menu, tabs, combobox, custom listbox, date picker, multi thumb slider | One canonical family contract and controller coordinate parts and shared services |
| 5 Specialist renderer | The pattern needs a dedicated rendering or document model | Virtualised collection, TokenField editing surface, specialised layout engine | Separate rendering mechanics from interaction state and semantic fallback |

These levels classify implementation responsibility. They are not a ranking of visual sophistication. A well styled native input remains level 1. Adding a border, icon or error message does not justify a controller.

All added JavaScript behaviour must enter an explicit machine. The browser's native state remains authoritative for browser owned operations. For example, the dialog controller observes the actual native open state; it must not maintain a second independent belief that the dialog is open. Pure calculations remain ordinary functions within the contract. A stateless formatter does not need a manufactured lifecycle.

Keep the machine format small and flat. Define states, events, guards, actions and effects explicitly. Do not introduce hierarchical statecharts as an incidental consequence of this audit. Independent lifecycles can have separate controllers with explicit messages; each must have one owner. A query request and a popup animation are separate lifecycles. Enumerating every possible combination in one large state list would obscure their ownership.

Define one canonical DOM contract for each scripted family. Direct attachment, a custom element and a React adapter must use the same controller. Adapters may translate naming and event shapes. They must not independently implement selection, dismissal, validation or keyboard navigation.

The existing Keel package already has useful attachment and ownership rules: complete options snapshots, stable part identities, explicit destruction, preserved light DOM and controlled request events. The new audit broadens the required component capabilities. It does not make the present limitations on menu composition, multiselect, virtualisation or date editing permanent constraints. [Current Keel behaviour contract](https://github.com/andyjessop/keel/blob/a2a17abf95178bb66005af7aff0c0b269c7555d0/packages/design-system/docs/contracts.md).

## Shared contracts

### Value ownership

A value is controlled when the host supplies its authoritative value and accepts or rejects requested changes. An uncontrolled control owns its value after initialisation and uses a default only as its starting or reset value. Document this separately for every channel: selected value, query text, expanded keys, focused date, sort descriptor and open state can have different owners.

Do not infer control of one channel from control of another. In the pinned ComboBox state implementation used by RAC, the input and selected values can be controlled, but it deliberately supplies `undefined` for the underlying `isOpen` and `defaultOpen` state options. Its `onOpenChange` callback reports changes; it does not establish a controlled open API. [ComboBox state implementation](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/combobox/useComboBoxState.ts).

**Keel requirement.** Preserve the established controlled mode contract: determine ownership at attachment; distinguish `null` from an omitted value; do not switch ownership during an attachment; never commit a controlled request optimistically. Host updates reconcile state and do not emit a second user request. For browser owned visibility, preserve observed change notifications and imperative commands unless a new controlled protocol is explicitly designed.

### Values and identity

Keep keys independent from position and labels. A key must remain stable while an item moves, its label changes or its DOM element is virtualised. An accessible label describes an item; it does not identify the item. A DOM ID establishes a document relationship; it is not automatically the collection key.

RAC uses different selection shapes across families. New Select and ComboBox value APIs use scalar or readonly array values according to selection mode. Collection selection APIs commonly expose `Set<Key>` or the sentinel `'all'`. A calendar date, a range and a collection of discrete dates are also different value types. Preserve these distinctions in the capability catalogue before choosing Keel's public serialisation. [Shared selection types](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-types/shared/src/selection.d.ts), [Select state types](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/select/useSelectState.ts).

**Proposal.** Use scalar attributes for simple declarative configuration. Use properties for collections, dates, structured values, callbacks and service instances. Do not invent an implicit JSON attribute protocol for every React prop. Define form serialisation separately from the in-memory value type.

### Interaction and focus

Activation, focus and selection are separate events. A button's pressed state is transient. A toggle's selected state persists. A listbox's highlighted option can differ from its committed selection. A tab can have focus without activating its panel when activation is manual.

React Aria normalises press interactions across pointer, keyboard and virtual activation. Its press callbacks include start, end, up, change and activation, with pointer type and event propagation behaviour. Native click remains relevant for links, forms and browser activation. Keel must choose one activation path and prevent duplicate application actions when normalised and native events coincide. [usePress](https://react-aria.adobe.com/usePress), [Press implementation](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/usePress.ts).

Use native sequential focus, roving tabindex or active descendant focus according to the family contract. Do not move DOM focus to listbox options inside an editable combobox when the input must retain text editing. Preserve text editing keys, composition events and modifier shortcuts. Focus restoration must check that the interaction still owns the transition and that the target is connected and usable.

### Availability and validation

Disabled, read only and pending describe different rules. Disabled controls usually cannot be activated. Read only controls preserve inspection and focus where the pattern permits it. Pending indicates an operation is in progress; RAC Button suppresses press and hover events while retaining focusability and announcing the pending state. A collection's `disabledBehavior` can disable selection alone or all relevant interaction. [Button source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Button.tsx), [Selection guide](https://react-aria.adobe.com/selection).

Invalid describes a value failing validation. Error describes an operation outcome or a displayed error message. A network failure can leave a field's value valid. An invalid field need not have performed an operation. Keep the machine, ARIA and styling projections consistent with those separate meanings.

RAC form validation supports native validation and ARIA based reporting, validation callbacks, explicit invalid state, and server validation errors through form context. FieldError can expose validation errors and validity details. A custom validator is not a general asynchronous workflow runner. Host owned async validation needs request identity, cancellation and stale result handling. [Forms guide](https://react-aria.adobe.com/forms), [RAC validation declaration](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/utils.tsx).

### Forms

Treat form submission, reset, validation, autofill and disabled fieldsets as separate acceptance cases. Test the submitted name and value, not just the visible text. Editable text and selected item identity can differ. A checkbox's unchecked state usually means the field contributes no entry. A multi value control can contribute repeated entries. Decide these behaviours for every Keel control.

Native descendants remain the simplest form integration when they meet the contract. A custom element can either coordinate native descendants or use the form associated custom element API. The latter introduces form value, validity, reset, disabled and state restoration responsibilities. Do not submit both a hidden native input and a form associated element for the same value. [HTML custom elements specification](https://html.spec.whatwg.org/multipage/custom-elements.html#custom-elements).

### Styling and semantic attributes

React Aria is unstyled at the component layer. Its parts expose default class names, render props, state selectors and layout variables. The website's example CSS is an example design, not a catalogue of required React Aria visual variants. Keel owns visual tone, density, size, radii, typography, colour and motion tokens. [Styling guide](https://react-aria.adobe.com/styling).

Some inline styles are functional geometry: a popup position, a slider thumb coordinate, a colour gradient or a virtual item offset. These do not establish a theme. Specify which values are owned by the adapter, which are authored by CSS, and which are available as read only geometry variables. Do not let a theme override a semantic position without changing the corresponding interaction calculation.

ARIA attributes express semantics to assistive technology. CSS data attributes express the public styling contract. Neither replaces the other. Adding a role creates an obligation to implement the interaction implied by that role. Prefer an adequate native element before adding custom ARIA behaviour. [ARIA Authoring Practices introduction](https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/).

### Composition

Record required parts, optional parts, repeated parts and the owner of each relationship. A label must name the interactive control or group, not merely the custom element wrapper. Description and error IDs must survive updates. A part lookup must not capture the parts of a nested component. A portal changes DOM ancestry and can change inherited styling and event paths. Native top-layer promotion preserves DOM ancestry while changing stacking and painting. Neither transfers ownership automatically.

React contexts, slots and render functions coordinate the RAC parts. Their Keel equivalents should be explicit part contracts, shared controllers and host rendering. A context export is integration infrastructure. It is not a proposed HTML element. Some RAC components render no element at all, including value providers and trigger coordination boundaries. [Customisation guide](https://react-aria.adobe.com/customization), [RAC public exports](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/exports/index.ts).

## Public DOM state vocabulary

The following vocabulary preserves the agreed Keel projection names. It describes what outside CSS can rely on. Internal machine state names remain private.

| Attribute | Public values | Meaning |
| --- | --- | --- |
| `data-ui-ready` | Boolean readiness projection; exact serialisation specified below | The controller is attached to complete markup and has reconciled its first usable snapshot |
| `data-ui-activity` | `idle`, `loading`, `working` | No active operation; obtaining data; or carrying out an action respectively |
| `data-ui-result` | `none`, `success`, `error`, `cancelled` | Outcome of the relevant operation, independent of activity |
| `data-ui-state` | Space separated tokens | Coexisting semantic and interaction conditions |

**Serialisation proposal.** Use `data-ui-ready="true"` or `"false"` for enhanced roots. Omit the readiness attribute for native and declarative components that do not require enhancement. Always use exact value selectors for readiness. Use explicit values for activity and result. Use token selectors for `data-ui-state`, such as `[data-ui-state~="invalid"]`. Readiness is not a second disabled flag: a native descendant may remain usable before enhancement.

| State token | Meaning and exclusion |
| --- | --- |
| `disabled` | Activation or the declared subset of interaction is unavailable; native disabled and ARIA semantics still apply |
| `readonly` | The value cannot be changed through this control; do not infer disabled |
| `invalid` | The relevant value fails the validation contract; do not infer an operation error |
| `empty` | The relevant value or collection has no content according to this family's definition; zero is not automatically empty |
| `stale` | Displayed data is known to need refresh or belongs to a prior accepted query; it may remain usable |
| `open` | A surface is actually open under its visibility contract |
| `expanded` | An expandable item or section exposes its descendants or content |
| `selected` | An item or toggle is part of the committed selection |
| `checked` | A checkable control has the checked semantic value |
| `mixed` | A checkbox presents an indeterminate condition; preserve its underlying boolean value and do not infer automatic three-state cycling |
| `pressed` | The current press interaction is active; this is not a persistent toggle selection |
| `highlighted` | A collection item is the current navigation or active descendant target |
| `current` | An item represents the current page, location, date or step; specify which one |
| `dirty` | A value differs from the defined baseline; the host or form controller owns that comparison |
| `touched` | The field has met the declared interaction threshold, commonly blur after interaction |

Define the subject of each projection. A listbox root can be empty while an option is selected in host state outside the currently loaded page. A checkbox group can be invalid while an individual checkbox remains valid. Put item state on the item and group state on the group. Do not copy every descendant token onto the root.

### Mapping React Aria states

| Source condition | Keel projection | Additional semantic or native contract |
| --- | --- | --- |
| `isDisabled` or `data-disabled` | `disabled` token | Use the appropriate native disabled or `aria-disabled` behaviour |
| `isReadOnly` or `data-readonly` | `readonly` token | Native readonly where supported; otherwise the pattern's interaction rule |
| `isInvalid` or `data-invalid` | `invalid` token | Correct `aria-invalid`, descriptions and form validity |
| `isPending` or `data-pending` on an action | `activity="working"` | Preserve the action's focusability and announcement policy |
| Collection loading or load more work | `activity="loading"` on its owner | Use busy and status semantics where the collection contract requires them |
| `isSelected` on a checkbox or switch | `checked` token | Native checked or the relevant checked semantics |
| `isSelected` on a toggle or collection item | `selected` token | `aria-pressed` or `aria-selected` according to the role |
| `isIndeterminate` on a checkbox | `mixed` token | Reflect the mixed value on the actual control |
| `isPressed` | `pressed` token | Do not convert it into persistent value state |
| Focused option under active descendant navigation | `highlighted` token | Keep DOM focus on the owner and maintain a valid active descendant ID |
| `isOpen` | `open` token | Reflect actual visibility; observe native dismissal |
| `isExpanded` | `expanded` token | Maintain expanded and controls relationships on the trigger |
| `isEmpty` or `data-empty` | `empty` token on the stated subject | An empty result is distinct from a loading or failed result |
| Calendar today or navigation current state | `current` token plus family metadata | Preserve the specific meaning of `aria-current` where applicable |
| `isEntering`, `isExiting` | Proposed `data-ui-transition="entering\|exiting\|idle"` | These are visual lifecycle projections; do not replace open or activity |
| `isDragging`, `isDropTarget`, resizing or range endpoints | Proposed family specific tokens or attributes | Add to the common vocabulary only after reconciling their meanings across families |

The transition projection and additional drag, resize, calendar range and placement attributes are proposals. They are not changes to the previously agreed vocabulary. The source catalogue lists the existing RAC selectors so each addition can be reviewed against evidence.

Use `:hover`, `:focus`, `:focus-visible` and `:focus-within` where they express the actual DOM condition. A controller may need a projected condition when focus remains on another element, when an interaction is intentionally normalised across input types, or when a part represents focus within a composite. Avoid a second mutable focus flag that can disagree with the browser.

### Projection example

```html
<ui-combobox
  data-ui-ready="true"
  data-ui-activity="loading"
  data-ui-result="none"
  data-ui-state="open stale">
  <label for="country-query">Country</label>
  <input id="country-query" role="combobox"
    aria-expanded="true" aria-controls="country-options"
    aria-autocomplete="list">
  <div id="country-options" role="listbox" aria-label="Countries"
    aria-busy="true"></div>
  <div role="status">Loading countries</div>
</ui-combobox>
```

This illustrates projections and semantic relationships. It is not a complete attachable Keel component definition. The final family contract must also specify parts, option IDs, form value, focus and dismissal rules.

```css
[data-ui-ready="false"] { --ui-enhancement-opacity: 0.7; }
[data-ui-activity="loading"] .ui-progress { visibility: visible; }
[data-ui-state~="invalid"] { --ui-field-border: var(--ui-danger); }
[data-ui-state~="highlighted"] { background: var(--ui-highlight); }
```

These selectors consume a projection. They do not change state, validate a value or establish accessibility. The example token names on the right hand side illustrate the relationship; they must be reconciled with Keel's actual token catalogue before implementation.

## Machine and adapter requirements

Every scripted family needs a transition table or equivalent executable definition. Record the owner, modes, context, events, guards, effects, cleanup and ignored events. The table must cover updates and lifecycle events as well as direct user interaction.

| Contract item | Requirement |
| --- | --- |
| Transition authority | One owner accepts every event that changes the interaction state |
| Deterministic decision | Guards and state updates use the supplied snapshot and event; effects run afterwards |
| Native observations | Browser state changes enter as observations and reconcile the machine |
| Effect identity | Async completions and timers carry an instance or operation generation when they can outlive their owner |
| Resource lifetime | Listeners, timers, observers, animation frames and pointer capture have explicit cleanup |
| Replacement | A later request invalidates the earlier request's authority to commit |
| Reentrancy | A host callback or DOM event cannot bypass transition serialisation or commit against an obsolete snapshot |
| Projection | ARIA, data attributes and render output derive from the accepted state and owned context |
| Destruction | Destroy is idempotent and prevents obsolete handles from affecting a replacement attachment |
| Reconnection | Specify which semantic values survive, which transient interactions reset and which document services are reacquired |

### Example action lifecycle

This proposed copy action demonstrates the required level of specificity. `generation` identifies the current clipboard attempt. The button is native; the controller adds the operation lifecycle.

| State | Event and guard | Next state | Effect or disposition |
| --- | --- | --- | --- |
| idle, succeeded, failed | ACTIVATE and enabled | working | Increment generation; clear prior result; request clipboard write |
| working | ACTIVATE | working | Ignore duplicate activation according to the action contract |
| working | RESOLVED with current generation | succeeded | Announce success; schedule owned feedback reset |
| working | REJECTED with current generation | failed | Store error outcome; announce a useful failure |
| any live state | Completion with obsolete generation | unchanged | Ignore the obsolete completion |
| succeeded, failed | RESET for current feedback generation | idle | Clear the operation result |
| any live state | DISCONNECT or DESTROY | destroyed | Invalidate generations; remove listeners and timers |
| destroyed | Any late event | destroyed | Ignore; do not mutate DOM or host state |

Projection: working means `activity="working"` and `result="none"`. Succeeded means `activity="idle"` and `result="success"`. Failed means `activity="idle"` and `result="error"`. Idle means `activity="idle"` and `result="none"`. The private machine names are not selectors. A cancellation policy may add a cancelled outcome; do not claim that cancelling observation reverses an already completed clipboard write.

### Composition boundaries

A combobox can coordinate an input controller, collection navigation and a popup service. The host can own a separate query operation. Each owner accepts its own events and publishes an explicit snapshot. No owner should independently rewrite another owner's selection or operation status.

An overlay's open lifecycle and its exit animation are related but distinct. A closed native dialog cannot be reported as open merely because an exit image remains visible. A reopening request during an exit must invalidate the old completion. Reduced motion, missing transition events and a removed anchor all need a defined completion path.

Do not replace a native modal with a second JavaScript focus trap merely to imitate React Aria internals. Audit the observable guarantees: modality, naming, focus entry, tab containment, nested overlays, dismissal and restoration. Meet them through the platform where possible and through a machine where additional behaviour is required.

## How to read the component chapters

Each family chapter records anatomy, value and ownership, public modes and callbacks, state projections, interaction rules, Keel disposition and acceptance cases. The API catalogue supplies the exact exported declarations and inherited members that would otherwise be repeated across every chapter.

Disposition terms have specific meanings. **Implement** adopts the capability. **Implement differently** preserves the observable guarantee using Keel's native HTML and controller architecture. **Proposed deviation** names a deliberate difference for approval. **Deferred** retains a requirement outside the first implementation tranche. **Unresolved** names a decision or evidence gap that prevents a final contract.

The proposed Keel level is an implementation recommendation. It is not evidence that Keel already provides that capability, and it is not an instruction to discard a simpler native implementation when that implementation satisfies the required use case.


## Actions and form controls

### Scope and evidence

This chapter records the public control contracts in the Adobe source snapshot `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`, dated 25 November 2026. Its `react-aria-components` package declares version `1.22.1`. The declarations, exports and implementations are the authority for API membership. Current documentation supplies examples and explanations. Presence in this source snapshot does not establish availability in a particular published package version.

The controls below have unprefixed exports in the inspected source. This chapter does not infer release stability from their appearance in the documentation navigation. It includes composed parts, public contexts and behavioural hooks where those affect implementation. Generic DOM event props and complete inherited declarations belong to the API annex.

**Documentation discrepancy.** Several current Markdown API pages mix similarly named Spectrum types into React Aria tables. `CheckboxGroup.md` lists visual props such as `isEmphasized`; `TimeField.md` lists `size`, `styles` and `UNSAFE_*`; `DateRangePicker.md` lists `maxVisibleMonths` and `commitBehavior`; `RangeCalendar.md` lists `visibleMonths`. These are not automatically React Aria Components props. The pinned declarations omit these visual props. In particular, `commitBehavior` belongs to `RangeCalendar`, not the React Aria Components `DateRangePicker` root. Source declarations must resolve these collisions before generating implementation requirements. [C01](#source-c01)

### Common contract for this family

React Aria Components separates a field owner from its DOM parts. A `TextField` coordinates a `Label`, an `Input` or `TextArea`, description text and an error message. A `DatePicker` additionally coordinates a trigger, popup, dialog and calendar. Putting the field's options on a visually similar descendant does not necessarily configure the owner.

Most value controls support controlled and uncontrolled operation. `value` or `isSelected` supplies the controlled value. `defaultValue` or `defaultSelected` initialises internal state. Change callbacks report a proposed new value in the component's data model, not a DOM event. Keel should retain its established distinction between change requests and accepted controlled snapshots. A source setter or callback is evidence for an observable contract; it is not a requirement to copy React's ownership model.

The common form options are `name`, an optional external `form` identifier, `isDisabled`, `isReadOnly`, `isRequired`, `isInvalid`, `validate` and `validationBehavior`, where the specific component exposes them. The field-level `validationBehavior` falls back to the enclosing `Form`, then to `native`. Native validation can prevent submission. ARIA validation communicates validity without relying on native submission blocking. An invalid field is not an unsuccessful network request. [C02](#source-c02)

Validation is more than a boolean. `ValidationResult` includes `isInvalid`, `validationErrors` and `validationDetails`. `FieldError` consumes the displayed validation result. A host can supply server errors through `Form.validationErrors`, keyed by submitted field name. A future Keel async validator needs an explicit lifecycle and revision identity; React Aria's synchronous `validate` contract does not supply remote request ownership. [C02](#source-c02)

React Aria `children`, `className` and `style` can receive render state where their types allow it. Public `state` objects are a separate escape hatch. A render prop without a documented selector does not become a public `data-*` attribute. The newer `render` API requires the expected DOM element type, one root and forwarding of props and refs. It does not permit arbitrary semantic substitution. [C03](#source-c03)

React Aria parts use React context and `slot` names to receive configuration. These slots are not Shadow DOM slots. Keel can implement the equivalent contract with native elements, `data-ui-part` relationships and controller registration. It should create a custom element for a useful independently owned component, not for every hook or context provider.

### Button

**Source contract.** `Button` renders button semantics. It exposes `type: 'button' | 'submit' | 'reset'`, defaulting to `button`, form association and submission overrides, `name` and `value`. `isDisabled` and `isPending` have different interaction contracts. Pending suppresses press and hover processing while retaining focusability and announcing the pending condition. It is not an ordinary disabled button. The host controls whether work is pending; `Button` does not start or complete the work itself. [C04](#source-c04)

The normalised activation callbacks are `onPress`, `onPressStart`, `onPressEnd`, `onPressUp` and `onPressChange`. `onPress` represents release over the target; `onPressUp` can occur even if the press began elsewhere. `PressEvent` carries interaction details, including `pointerType`, and supports `continuePropagation()`. `onClick` is a compatibility alias in the inspected API. Focus and hover callbacks are independent. `autoFocus`, `excludeFromTabOrder` and `preventFocusOnPress` affect focus behaviour. [C04](#source-c04), [C05](#source-c05)

**Exposed state.** Root selectors are `data-hovered`, `data-pressed`, `data-focused`, `data-focus-visible`, `data-disabled` and `data-pending`. `variant`, size, tone and icon placement in documentation starter examples are wrapper design decisions, not intrinsic Button behaviour variants.

**Keel counterpart.** Use a native button at level 1. Attach a level 3 press or pending controller only when its additional behaviour is required. Project host-owned pending work as `data-ui-activity="working"`; its eventual result belongs to the host's operation. Do not mark the operation successful merely because a press callback returned. Reserve a custom element for a compound asynchronous action with an explicit reason to own that operation.

**Acceptance cases.** Keyboard, mouse, touch and virtual activation cause one action. Pointer departure cancels or suspends the press as specified. Pending activation cannot repeat the action and does not lose focus. Form submit and reset retain their native meanings. A pending indicator remains available to assistive technology while visual appearance is delayed. Removing or disabling the control during a press leaves no active press listener or stale result. [C04](#source-c04), [C05](#source-c05)

### Link

**Source contract.** `Link` represents navigation. The navigation surface includes `href`, `target`, `rel`, `download`, `hrefLang`, `ping`, `referrerPolicy` and router options. It shares normalised press, hover and focus behaviour, but has no value-selection model. Disabled links prevent activation. Current-item rendering is derived from `aria-current`. The implementation uses an anchor when a destination exists and supports link semantics without an `href` through its adapter behaviour. [C06](#source-c06)

**Exposed state.** `data-current`, `data-hovered`, `data-pressed`, `data-focused`, `data-focus-visible` and `data-disabled`.

**Keel counterpart.** A native anchor is level 1. A router adapter is a separate integration layer. Styling an anchor like a button does not change its semantic role. A custom element that replaces an anchor would need to reproduce browser navigation, context menus and modified activation; ordinary links do not require that abstraction.

**Acceptance cases.** Normal activation, modified activation, new-tab opening, download and external targets remain distinct. A disabled or current visual style does not silently change navigation ownership. A handler for selection elsewhere in a collection must not consume a modified link activation without an explicit contract.

### ToggleButton and ToggleButtonGroup

**Source contract.** A standalone `ToggleButton` has boolean `isSelected` or `defaultSelected`, with `onChange(boolean)`. Its pressed gesture and selected value are separate. It exposes the press and focus options of a toggle button, but does not inherit `Button.isPending`. In a group, its `id: Key` identifies it in the group's selection. Outside a group, that identifier serves as its DOM identifier. [C07](#source-c07)

`ToggleButtonGroup` owns `selectedKeys` or `defaultSelectedKeys`, each an `Iterable<Key>`, and emits `onSelectionChange(Set<Key>)`. It supports `selectionMode: 'single' | 'multiple'` with default `single`; `disallowEmptySelection`; `orientation: 'horizontal' | 'vertical'` with default `horizontal`; and group-wide `isDisabled`. Individual items can also be disabled. `SelectionIndicator` can supply a visual transition between selected items without owning selection. [C08](#source-c08)

**Exposed state.** The button exposes hovered, pressed, focused, focus-visible, disabled and selected. The group exposes `data-orientation` and `data-disabled`, and its render state includes `ToggleGroupState`. No `data-selected` on the group describes its selected key set.

**Keel counterpart.** A standalone native button with `aria-pressed` plus a level 3 toggle machine. A group is level 4 when it coordinates selection constraints and roving focus. Model the selected set as context data, not one machine state per possible set. Use `data-ui-state~="selected"` for the selected toggle and `pressed` for the current gesture.

**Acceptance cases.** Single and multiple selection remain distinct. Empty-selection constraints are enforced after an attempted deselection. Disabled items are unavailable for activation. Arrow navigation respects orientation and direction. Controlled refusal changes neither committed selection nor `aria-pressed`. Removing an item reconciles focus and selection by the defined ownership policy.

### Checkbox and CheckboxGroup

**Source contract.** The source exports both the compact `Checkbox` and the more explicit `CheckboxField` plus `CheckboxButton` composition. The compact `Checkbox` export is marked deprecated in favour of those separate parts. `CheckboxField` owns selection, validation, submitted value and description relationships. `CheckboxButton` supplies the interactive labelled control. The compact Checkbox combines these responsibilities. The underlying input remains a checkbox; the word Button in the part name does not mean an HTML button. [C09](#source-c09)

Selection is boolean through `isSelected`, `defaultSelected` and `onChange(boolean)`. `isIndeterminate` is a presentation override. It does not turn the checkbox into an automatically cycling three-value state machine. The submitted string `value` is separate from selection. `inputRef` points to the internal input; label/field root refs refer to different elements. Required, read-only, invalid and validation behaviour are available in the field contract. [C09](#source-c09)

`CheckboxGroup` owns `value: string[]`, `defaultValue: string[]` and `onChange(string[])`; each child contributes its own string `value`. The group coordinates a label, descriptions, errors, group validation and disabled/read-only inheritance. A required group represents the group requirement rather than requiring every checkbox to be selected. It uses ordinary checkbox navigation, not the exclusive roving-focus model of RadioGroup. [C10](#source-c10)

**Exposed state.** The compact control and interactive part expose selected, indeterminate, hovered, pressed, focused, focus-visible, disabled, readonly, invalid and required. `CheckboxField` exposes selected, indeterminate, disabled, readonly, invalid and required. `CheckboxGroup` exposes disabled, readonly, required and invalid. Pointer and focus flags belong to the interactive part, not automatically to the field owner.

**Keel counterpart.** Use native checkboxes at level 1 and field/group markup at level 2. A controller is warranted for group constraints, controlled selection, mixed projection or normalised interaction. Preserve the underlying boolean in the model when presenting `mixed`. Map the checked value to `data-ui-state~="checked"` and the mixed appearance to `mixed`; do not translate all React Aria `isSelected` values into the same Keel token regardless of semantic role.

**Acceptance cases.** Form submission uses selected values and excludes disabled controls. Indeterminate rendering persists while the host maintains it. Read-only controls remain inspectable and cannot mutate. Group requirements accept a valid nonempty selection without requiring every item. Label activation, input focus and error descriptions target the actual input. Reset restores the appropriate uncontrolled defaults and sends requests under Keel's controlled contract.

### RadioGroup and Radio

**Source contract.** `RadioGroup` owns a selected string or `null`, a default value, an `onChange(string)` callback, orientation, form name and group validation. The uncontrolled default is `null`. `Radio` remains available as a deprecated compact part; the source recommends `RadioField` and `RadioButton`, which separate item layout from the interactive labelled radio input. A RadioField identifies its value within the enclosing group; it does not become a separately selectable owner. Individual disabled state can coexist with group-wide disabled or read-only state. [C11](#source-c11)

`orientation` defaults to `vertical`. Arrow interaction coordinates the group's active input and selected value. Group focus and blur events are distinct from focus on an individual input. Description and error relationships need separate IDs for group-level and item-level text. The source exposes `RadioGroupState` through context and render state, but that does not require an equivalent public mutable state object in Keel.

**Exposed state.** Group: orientation, disabled, readonly, required and invalid. Item field: selected, disabled, readonly, invalid and required. Interactive item: those flags plus hovered, pressed, focused and focus-visible.

**Keel counterpart.** Native same-name radio inputs plus a fieldset/legend are the default level 1 and level 2 representation. Use level 3 or level 4 only for the additional controlled or composite behaviour the feature actually requires. Checked radio value maps to `checked`; the group's value is data.

**Acceptance cases.** At most one selected value is represented; an empty group remains unselected until a value is chosen. Required validation demands a selection without automatically selecting an item. Tab entry and arrow movement follow the declared interaction contract, including direction and disabled items. Read-only and disabled have distinct focus and mutation effects. Required validation is attached to the group. Host-controlled rejection does not create a visible radio selection that disagrees with the accepted value.

### Switch

**Source contract.** `Switch` is a boolean on/off control using `isSelected`, `defaultSelected` and `onChange(boolean)`. Its role is switch rather than checkbox. It has no mixed value. The compact `Switch` export is deprecated in favour of `SwitchField` and `SwitchButton`. The compact Switch type deliberately omits `isRequired`, `isInvalid`, `validate` and validation behaviour. SwitchField supplies these through its field contract. Treating the two APIs as interchangeable would lose this distinction. [C12](#source-c12)

The field accepts a submitted `name` and `value`, form association, disabled/read-only behaviour and an `inputRef`. The button part handles hover and the input's interaction state. A switch is not defined by a particular pill shape, thumb animation or colour.

**Exposed state.** Compact Switch: selected, hovered, pressed, focused, focus-visible, disabled and readonly. SwitchField adds invalid and required to its value/availability state. SwitchButton adds invalid and required to interactive state. The render state includes the toggle state object.

**Keel counterpart.** Native checkbox input with switch semantics, styled by Keel, at level 1 or 2. Add a level 3 machine for controlled changes or side effects. Represent the value as `checked`. A network request triggered by switching is host-owned work until a compound component contract explicitly assigns it to the switch.

**Acceptance cases.** The accessible role and on/off state agree with the input. Keyboard and label activation produce one change. Read-only prevents mutation while preserving the agreed inspection/focus behaviour. Async rejection restores or preserves the accepted state without conflating `invalid` with an operation result.

### TextField and its native parts

**Source contract.** `TextField` coordinates string `value`, `defaultValue` and `onChange(string)` with a visible `Label`, `Input` or `TextArea`, `Text slot="description"` and `FieldError`. Field options include `type`, `inputMode`, `enterKeyHint`, `autoComplete`, `autoCorrect`, `spellCheck`, `minLength`, `maxLength`, `pattern`, form association and validation. `placeholder` belongs to the Input part in the React Aria Components composition, rather than the TextField root. [C13](#source-c13)

`Input` retains native input attributes and events. `TextArea` retains native textarea attributes and events. These parts can therefore receive native event handlers whose payload is a DOM/React event even when the owner uses a value callback. The APIs must not be mechanically renamed to one event signature. The field does not supply rich-text editing, input masks, a character counter or an async validation service. Those would be separate compositions or extensions.

**Exposed state.** TextField root: disabled, invalid, readonly and required. Input/TextArea: hovered, focused, focus-visible, disabled and invalid. The root does not expose an `empty`, `dirty` or `touched` selector as a universal inherited field feature.

**Keel counterpart.** A labelled native input or textarea is level 1; help/error composition is level 2. A field controller can derive Keel `empty`, `dirty` and `touched` only after their lifecycle is defined. Empty should be based on the relevant value, not a placeholder's visibility. Dirty requires a defined baseline and reset rule. Touched requires a defined interaction boundary.

**Acceptance cases.** Composition input, paste, cut, undo, selection, autofill and browser editing remain usable. Value callbacks and raw input events do not accidentally double-commit. Required and pattern validation distinguish empty from invalid. The description and error remain separately addressable. Reset, externally controlled updates and DOM reconnection preserve the ownership contract.

### SearchField

**Source contract.** SearchField adds a string search value, `onSubmit(value)` and `onClear()` to text-field behaviour. It composes Label, Input, a clear Button, description and error parts. The default input type is `search`. Enter invokes `onSubmit` when supplied; without that callback, the source preserves the input's normal form submission path. Escape clears a nonempty query. An already empty search leaves Escape available to its parent interaction. [C14](#source-c14)

The clear button keeps or restores focus to the input, including touch interaction where losing focus could close the software keyboard. The hook intentionally orders keyboard handling to avoid leaking Escape from a nested autocomplete into an ancestor dialog. This is an interaction ownership requirement, not merely a visual clear icon.

**Exposed state.** Root: empty, disabled, invalid, readonly and required. The input and clear button expose their own normal interactive states. `SearchFieldState` is available in the render contract. Loading suggestions and the success or failure of a search request are not owned by SearchField.

**Keel counterpart.** A level 3 controller on native search markup. Use the shared `empty` token. A query request lifecycle can project `data-ui-activity="loading"` on a separate owner that is responsible for fetching results. Clearing the field and cancelling an active query are different events even if the host chooses to perform both.

**Acceptance cases.** Clear retains input focus. Escape consumes only the relevant nonempty search interaction. Enter has one defined owner in a form, autocomplete or nested overlay. Disabled/read-only prevent clearing. An obsolete search response cannot repopulate a cleared or replaced query.

### NumberField

**Source contract.** NumberField owns a committed numeric value and an editable text representation. `value`, `defaultValue` and `onChange(number)` are numeric. The source state can represent an empty value with `NaN`. The user may temporarily type a partial representation that is not yet a valid committed number. `formatOptions: Intl.NumberFormatOptions` affects both formatting and accepted input. [C15](#source-c15)

Numeric configuration includes `minValue`, `maxValue`, `step` and `commitBehavior: 'snap' | 'validate'`, default `snap`. Snap clamps to the bounds and aligns to a supplied valid step. Step alignment starts at the supplied minimum, or zero when there is no minimum. Validate retains out-of-range or off-step values for validation rather than applying those corrections; rounding through the configured formatter can still occur. `isWheelDisabled` disables wheel-based increments; the source also suppresses wheel changes when disabled, read-only or outside the field's focus region. Increment/decrement labels can be overridden. [C15](#source-c15)

Parts are Label, Input, Group, `Button slot="increment"`, `Button slot="decrement"`, description and FieldError. The source hook returns separate props for each part. Spin-button semantics and keyboard commands operate over the same numeric state as pointer steppers. Locale-sensitive parsing is part of the contract; replacing it with `parseFloat` would change valid input.

**Exposed state.** Root: disabled, readonly, required and invalid. Input, buttons and optional Group expose their own interaction projections. There is no root `data-editing`, `data-at-min` or `data-at-max` selector in the inspected contract.

**Keel counterpart.** Use native number input if native behaviour satisfies the product requirement. A formatted locale-aware number field is level 3 or 4 with a machine that separates edit text from committed number. Suggested events include `INPUT`, `COMMIT`, `INCREMENT`, `DECREMENT`, `RESET` and `HOST_VALUE`. Snap versus validate is policy data, not an accidental difference between blur and button handlers.

**Acceptance cases.** Partial minus signs, decimal separators and empty text can be edited without premature destructive formatting. Commit follows the chosen policy. Min/max, nonzero minimum, fractional step, percent/currency formatting, paste and non-Latin digits are covered. Pointer repeat and wheel interactions stop after disable/disconnect. A controlled host value cannot be overwritten by a stale edit commit.

### Slider

**Source contract.** Slider accepts a scalar number or an array of numbers. The callback shape follows the chosen value shape. `onChange` reports changes while adjustment proceeds; `onChangeEnd` reports the end of an adjustment. Defaults are `minValue=0`, `maxValue=100`, `step=1` and horizontal orientation. `formatOptions` controls formatted value output. Multiple thumbs share one ordered value model and need individual names and accessible labels. [C16](#source-c16)

Parts are Slider, Label, SliderOutput, SliderTrack, SliderFill and SliderThumb. SliderThumb uses an `index` defaulting to 0 and supports per-thumb disabled state, `name`, `form` and `inputRef`. A hidden native range input supplies input semantics. SliderFill has an `offset` defaulting to 0. Fill geometry is derived from values and orientation; it is not a second source of slider state.

**Exposed state.** Slider and output: orientation and disabled. Track and fill: those values plus hovered. Thumb: dragging, hovered, focused, focus-visible and disabled. Value, limits and formatted output are render data, not boolean selectors.

**Keel counterpart.** A native range input is level 1 for the simple scalar case. A coordinated range/multiple-thumb slider is level 4. A drag machine owns pointer capture or equivalent listeners and cancellation; the value model constrains ordering and limits. A `dragging` token would be an explicit addition to Keel's vocabulary, not a synonym for `working` or `pressed`.

**Acceptance cases.** Keyboard and pointer adjustments use the same scale. Orientation and RTL affect movement correctly. Multiple thumbs preserve their identities and allowed ordering. Track press chooses a valid target thumb. Disabled thumbs do not move. End notifications occur once per completed adjustment. Cancellation, pointer loss, resize and disconnect release resources and leave a defined final value.

### Form and structural field parts

**Source contract.** `Form` renders a native form and provides validation configuration and server-error context. Its public surface includes `action`, `method`, `encType`, `target`, `autoComplete`, `autoCapitalize`, `onSubmit`, `onReset`, `onInvalid`, `validationBehavior` and `validationErrors`. React action-function integration belongs to the React adapter. The underlying browser form boundary remains meaningful. `Form` does not provide a submission queue, retry policy or network cancellation model. [C02](#source-c02)

`FieldError` renders only when the displayed validation result is invalid. Its children may be a render function over `isInvalid`, `validationErrors` and `validationDetails`. Its `elementType` defaults to `span`; a block container is required for block-level error content. `Label` and `Text` can change their element type according to the parent's semantic contract. A radio-group label is not necessarily a native input label. [C17](#source-c17)

`Group` defaults to role `group`, with optional `region` or `presentation`. It exposes disabled, invalid and read-only props and coordinates hover/focus-within styling. The implementation projects `data-readonly` in addition to its documented render-state flags. Group's configuration must not be interpreted as a native fieldset automatically disabling arbitrary unrelated descendants. [C18](#source-c18)

**Keel counterpart.** Native form, label, fieldset/legend, description and output elements are level 1 or 2. Controllers implement only the missing validation, association or enhanced submission behaviour. Do not create `ui-label`, `ui-text` or `ui-error` elements merely because React uses components for these parts. A shared field contract should define ID ownership, error timing, description precedence, native validity and form reset once.

**Acceptance cases.** A form's invalid event identifies the correct field. Server errors match submitted names. Correcting a field follows the defined server-error clearing rule. Reset restores values and validation display. Read-only differs from disabled in submission. Multiple described-by IDs survive enhancement and cleanup. Destroy restores only attributes still owned by the controller.

## Date and time controls

### Date model

`DateValue` is `CalendarDate | CalendarDateTime | ZonedDateTime`. `TimeValue` is `Time | CalendarDateTime | ZonedDateTime`. The first distinction is whether the value has only a calendar date, a date plus local clock time, or a date/time associated with a time zone. A JavaScript timestamp is not an interchangeable substitute. The mapped callback types preserve the relevant date/time class. Empty fields can report `null`. [C19](#source-c19)

Date/time fields are segmented editors. Their order, punctuation, month names, hour cycle and calendar system depend on locale. A placeholder value influences editing structure and defaults without being a committed selection. Granularity controls the smallest displayed unit; hiding a time-zone label does not remove the time zone from the value. [C19](#source-c19)

Keel needs a deliberate date model and conversion boundary. Reusing `@internationalized/date` as a framework-independent value dependency is a plausible implementation choice. Copying only the visible calendar would leave parsing, calendar arithmetic, daylight-saving transitions and serialisation undefined. Those are product contracts even when they live in a shared service rather than a custom element.

### DateField and TimeField

**Source contract.** DateField exposes a typed `value`, `defaultValue`, `onChange(mappedValue | null)`, `minValue`, `maxValue`, `isDateUnavailable`, `placeholderValue`, `hourCycle: 12 | 24`, `granularity`, `hideTimeZone`, `shouldForceLeadingZeros`, form association and validation. Granularity supports day, hour, minute and second according to the value being edited. [C20](#source-c20)

TimeField uses the same segmented parts but a time-value contract. Its granularity is hour, minute or second, default minute. Its min/max and placeholder are time values. A DateField date-availability callback is not part of the TimeField contract. Both accept disabled, read-only, required and invalid behaviour. [C19](#source-c19), [C20](#source-c20)

Parts are the field root, Label, DateInput, DateSegment, description and FieldError. DateInput's child function receives each segment. DateSegment's `segment` argument is a model object, not a string label. Segment metadata includes type, text, numeric value and range where applicable, placeholder and editability. Literal separators are not editable numeric segments. The focus manager coordinates movement between editable segments. [C20](#source-c20)

**Exposed state.** Root: invalid, disabled, readonly and required. DateInput: hovered, focus-within, focus-visible, disabled and invalid. DateSegment: hovered, focused, focus-visible, placeholder, readonly, disabled, invalid and `data-type`. The segment's literal/month/day/hour identity is structural data rather than a lifecycle state.

**Keel counterpart.** Native date/time controls remain level 1 where their UI and browser behaviour meet the requirement. A custom segmented editor is level 4. The controller owns segment navigation, editing buffer, value completion and validation; the host owns markup and the chosen date model. An independently usable `ui-date-field` or `ui-time-field` is reasonable. DateSegment is a part of that owner, not a separate autonomous custom element.

**Acceptance cases.** Arrow increments, digit input, segment advance, deletion and focus movement preserve complete values and partial edits. Literal segments are skipped. Locale and calendar changes recompute display without changing the underlying instant unintentionally. Invalid dates, leap days, min/max, unavailable dates, 12/24-hour conversion and time-zone transitions follow the model. Clearing a segment does not silently submit an old complete value. Form reset and host-value replacement update all segments consistently.

### DatePicker

**Source contract.** DatePicker composes a DateField with a calendar popup. It adds `isOpen`, `defaultOpen`, `onOpenChange`, `shouldCloseOnSelect: boolean | (() => boolean)` defaulting to true, `pageBehavior` and `firstDayOfWeek`. Its selected value remains the typed date value, distinct from popup visibility and calendar focus. [C21](#source-c21)

Parts are Label, Group, DateInput/DateSegment, trigger Button, Popover, Dialog, Calendar and its parts, description and FieldError. The root provides props and state to these descendants. The calendar's visible duration, grid layout and optional month/year controls are configured on those descendants; they are not all DatePicker root props.

**Exposed state.** Root: focus-within, focus-visible, disabled, readonly, invalid, required and open. The nested popover adds placement and entry/exit states according to the overlay contract. Calendar cells have their own state matrix.

**Keel counterpart.** A level 4 composite with one accepted date owner, an editor machine, a calendar-selection machine and an overlay lifecycle owner. Avoid enumerating every combination in one large flat machine; small flat machines can communicate through explicit events. Preserve Keel's native-popover or dialog ownership rule when adapting React Aria's controlled visibility contract. The difference must be documented rather than hidden in an adapter.

**Acceptance cases.** Input editing and calendar selection converge on one accepted value. Opening does not change the selected date. Focus enters the appropriate date and returns according to the dismissal cause. Escape closes the relevant child surface only. Choosing a date obeys `shouldCloseOnSelect`. Disabled/read-only behaviour is consistent across segments, trigger and calendar. A host update during an open popup does not commit a stale draft accidentally.

### DateRangePicker

**Source contract.** DateRangePicker accepts `{start, end}` typed values through `value` and `defaultValue`, with `onChange(range | null)`. It has the DatePicker visibility and formatting options, plus `allowsNonContiguousRanges`, an `isDateUnavailable(date, anchorDate)` callback, and `startName`/`endName` for form submission. `name` is omitted from its inherited input DOM options. [C22](#source-c22)

The field group contains DateInputs with `slot="start"` and `slot="end"`, separated by host markup. The popup contains a RangeCalendar. Selection of the first boundary is distinct from committing a complete range. DateRangePicker does not publicly inherit RangeCalendar's `commitBehavior`; supply that policy on the RangeCalendar child. Root options such as Spectrum's `maxVisibleMonths` must not be inferred from the colliding documentation table.

**Exposed state.** The root has the DatePicker state matrix; start/end editors and cells expose their own state. A half-completed range is not represented by an invented global `loading` flag.

**Keel counterpart.** A level 4 range editor and calendar composition. Define how empty, partial, reversed and rejected ranges are represented internally and which of them can cross the public change boundary. Both inputs belong to one range owner, but can have separate edit buffers and submission names.

**Acceptance cases.** Editing either endpoint validates the complete range. Start/end names serialise independently. A range spanning unavailable dates follows `allowsNonContiguousRanges`. Anchor-sensitive availability updates during selection. Controlled rejection, mid-selection dismissal, blur and reset have defined outcomes. Focus return does not select an incomplete draft.

### Calendar

**Source contract.** The current Calendar supports `selectionMode: 'single' | 'multiple'`, default single. Its `CalendarValueType<T, M>` is a scalar for single mode and a readonly array for multiple mode. Multiple discrete dates are different from a continuous range. Selection, focused date and visible date window are independent values. [C23](#source-c23)

Configuration includes `value`, `defaultValue`, `onChange`; `focusedValue`, `defaultFocusedValue`, `onFocusChange(CalendarDate)`; `minValue`, `maxValue`, `isDateUnavailable`; disabled/read-only/invalid state; `autoFocus`; `visibleDuration` defaulting to one month; `pageBehavior: 'single' | 'visible'`; `selectionAlignment: 'start' | 'center' | 'end'` default centre; `firstDayOfWeek`; `weeksInMonth`; and a `createCalendar(identifier)` factory. `pageBehavior` controls whether navigation advances one unit or the whole visible duration. [C23](#source-c23)

Parts are Calendar, previous/next Buttons, CalendarGrid, CalendarGridHeader, CalendarHeaderCell, CalendarGridBody, CalendarCell and headings. CalendarGrid accepts a date-cell render function or explicit header/body composition, a `DateDuration` offset and `weekdayStyle: 'narrow' | 'short' | 'long'`. A month grid is a table; the cell's interactive surface is distinct from its outer table cell. The source also exports CalendarHeading, CalendarMonthPicker and CalendarYearPicker. [C24](#source-c24)

CalendarHeading has an offset and formatting options; the month/year pickers provide render callbacks with props for choosing a month or year. `visibleYears` defaults to 20 in the year picker. They are customisation points within the calendar's focus/window model, not separate selected-date owners.

**Exposed state.** Root: disabled and invalid. Cell: hovered, pressed, selected, selection-start, selection-end, focused, focus-visible, disabled, outside-visible-range, outside-month, unavailable, invalid and today. The source distinguishes disabled dates from unavailable dates: unavailable dates remain focusable but cannot be chosen; disabled dates cannot be chosen and are excluded from focus. Today, focus and selection are independent.

**Keel counterpart.** A level 4 calendar component backed by a date model, collection navigation and selection machines. Use native table structure where applicable and attach behaviour to parts. Derived cell flags should not be independently mutable. Keep `selected` for selection and use the proposed mapping of today to `current` on a calendar cell, with its meaning explicitly defined as the current date. Propose `unavailable`, `selection-start`, `selection-end`, `outside-month` and `outside-visible-range` as component-specific extensions or structured attributes. These additions remain separate from the agreed common vocabulary.

**Acceptance cases.** Keyboard day/week/month/year movement follows the current calendar system and direction. Focus-only movement does not commit selection. Multiple selection returns an array with stable date semantics. Visible grids do not create duplicate tabbable dates. Min/max, unavailable callbacks, adjacent-month cells, month/year selectors and fixed week counts agree. A locale change updates labels and week layout without changing committed dates.

### RangeCalendar

**Source contract.** RangeCalendar shares the calendar-window and focus contract but owns one `{start, end}` range. Its state includes an anchor date, highlighted range and dragging state in addition to the committed range. `allowsNonContiguousRanges` changes whether an interior unavailable date is permitted. `isDateUnavailable(date, anchorDate)` can change availability after the first boundary is chosen. [C25](#source-c25)

`commitBehavior` defines what occurs when focus leaves mid-selection or a pointer is released outside: `clear`, `reset` or `select`, with default `select`. These policies respectively clear the selection, restore the previous selection or commit the highlighted range. They affect event order and must be explicit transitions. The hook owns the outside-interaction listeners and applies the policy; a render-only wrapper cannot reproduce it. [C26](#source-c26)

**Exposed state.** Root and cell selectors are the Calendar matrix. The source state exposes `anchorDate`, `highlightedRange` and `isDragging`; these do not imply new public root selectors. Selection-start/end belong to each cell.

**Keel counterpart.** A level 4 calendar with a range-selection machine such as `resting` and `choosingEnd`, plus pointer interaction as an owned sub-operation. Keep the prior committed range and provisional highlight as separate context data. The host must be able to reject a complete controlled range without making the draft authoritative.

**Acceptance cases.** Two clicks, keyboard extension and drag selection agree on inclusive endpoints. Reverse-direction selection normalises the range as specified. Blur and outside release exercise all three policies. Disabled dates and unavailable dates are handled distinctly. Pointer cancellation and disconnect dispose listeners. A stale outside event cannot commit a new selection session.

## Colour controls

### Colour values and shared parts

React Aria's public `Color` abstraction supports RGB, HSL and HSB spaces, channel values and ranges, conversion, formatted values, CSS/string serialisation and localised colour/channel names. `parseColor` parses the supported string formats and throws for an unsupported value. `getColorChannels` returns the three non-alpha channels for a space. This is a bounded colour model; it should not be described as accepting every CSS colour syntax. [C27](#source-c27)

Colour controls generally accept `string | Color` and return `Color`. ColorField also permits `null`. Colour change and end-of-adjustment callbacks are distinct where present. `ColorThumb` is shared by ColorArea, ColorSlider and ColorWheel. It exposes opaque preview colour plus dragging, hover, focus, focus-visible and disabled state. The controls calculate gradients, thumb positions and other geometry; these functional inline styles do not constitute a theme. [C28](#source-c28)

Keel should separate this shared value model from DOM controllers. CSS owns decorative presentation and tokens. JavaScript may derive a gradient from a colour value or a thumb position from a channel value because those values represent the control's data.

### ColorArea

**Source contract.** ColorArea edits two channels on a two-dimensional surface. It accepts value/defaultValue, `onChange(Color)`, `onChangeEnd(Color)`, `colorSpace`, `xChannel`, `yChannel`, disabled state and form association. `xName` and `yName` name the two channel inputs. Axis channels must belong to the selected colour space. Its child ColorThumb supplies the interactive handle. [C29](#source-c29)

**Exposed state.** Root: disabled, with the colour-area state object available to render functions. Dragging/focus/hover belong to ColorThumb. There is no universal root `selected` flag for the chosen colour.

**Keel counterpart.** Level 4 or level 5 depending on the renderer, with a two-axis adjustment machine and semantic channel inputs. A renderer is specialist when it owns custom drawing/hit testing; merely using a CSS gradient does not force that level.

**Acceptance cases.** Pointer movement maps to both channels and clamps at boundaries. Keyboard adjustment exposes both channel meanings. The unedited channel and alpha remain intact. Channel changes, resizes, direction and disabled/disconnect during dragging have explicit outcomes. Each submitted channel uses its own name.

### ColorSlider

**Source contract.** ColorSlider edits one required `channel: ColorChannel`, with optional `colorSpace`, horizontal/vertical orientation, value/defaultValue, continuous `onChange`, `onChangeEnd`, disabled state, form/name. It composes Label, SliderOutput, SliderTrack and ColorThumb. Limits and formatting come from the selected channel, not arbitrary Slider min/max props. [C30](#source-c30)

**Exposed state.** Root: orientation and disabled. Shared track/output parts and ColorThumb expose their applicable state. Channel labels, gradient and formatted values derive from the colour state.

**Keel counterpart.** Reuse the slider controller's pointer and keyboard machinery with a colour-channel value adapter. Do not implement a separate gesture system for every colour space.

**Acceptance cases.** RGB, hue, saturation, lightness/brightness and alpha use their proper ranges. Changing one channel preserves the others. Alpha changes preserve the opaque thumb preview contract while the swatch shows transparency. Keyboard and pointer gestures produce equivalent values and exactly one end notification.

### ColorWheel and ColorWheelTrack

**Source contract.** ColorWheel adjusts hue in an HSL or HSB value. It accepts value/defaultValue, change/end callbacks, disabled state, name/form and required `outerRadius`/`innerRadius` geometry. The default colour is `hsl(0, 100%, 50%)`. ColorWheelTrack renders the circular gradient; ColorThumb handles adjustment. [C31](#source-c31)

**Exposed state.** Wheel and track: disabled. Thumb: dragging, hovered, focused, focus-visible and disabled. The selected hue is data. Track dimensions are functional geometry.

**Keel counterpart.** A specialised level 4 or level 5 controller whose pointer adapter converts a position to hue. Reuse the colour model and semantic slider interaction contract.

**Acceptance cases.** Hue wraps consistently at the angular boundary. Keyboard movement, pointer drag and value serialisation agree. Other channels are retained. Resizing does not leave stale centre coordinates. Radius validation and a zero-size/disconnected track have defined behaviour. End/cancel paths release gesture resources.

### ColorField

**Source contract.** ColorField is an editable colour input with value/defaultValue and `onChange(Color | null)`. Without `channel`, it displays RGB hex. With `channel`, it edits a channel in the specified colour space. It supports the common field, form and validation contract and `isWheelDisabled` for channel adjustment. Parts are Label, Input, description and FieldError; number-field-like channel behaviour can supply increment/decrement mechanics. [C32](#source-c32)

**Exposed state.** Root: disabled, invalid, readonly, required and `data-channel`, whose value is `hex` or the chosen channel. Input exposes its normal interaction state. The channel label is configuration, not activity.

**Keel counterpart.** A level 3 formatted text controller, sharing edit-buffer/commit principles with NumberField and using a colour parser/formatter service. Empty and invalid text must remain distinguishable from the last accepted colour.

**Acceptance cases.** Hex editing, invalid partial text, empty/null, channel edits and blur commits behave consistently. A null field does not silently become a valid black value. Changing spaces converts the value while retaining the intended colour. Validation and reset target the actual submitted input. Wheel changes are gated correctly.

### ColorSwatch

**Source contract.** ColorSwatch displays `color: string | Color` with an optional localised `colorName`. The generated accessible description can be overridden with a domain-specific colour name. It has no selection callback and no selection owner. Render data contains the parsed colour; there are no colour-swatch-specific `data-*` flags. [C33](#source-c33)

**Keel counterpart.** Level 1 or 2 markup with an accessible description and visual swatch. A parser or localised naming function is a utility, not a lifecycle. A custom element is optional only if dynamic value rendering provides a concrete integration benefit.

**Acceptance cases.** Transparent and partially transparent values have meaningful descriptions and visible backgrounds. A decorative duplicate can be hidden without losing the actual control's accessible name. A swatch never becomes focusable or selectable merely because it is styled like a button.

### ColorSwatchPicker and ColorSwatchPickerItem

**Source contract.** ColorSwatchPicker selects one colour from items. Value/defaultValue accept `string | Color`; `onChange` returns Color. `layout` is `grid` by default or `stack`. The implementation delegates to a single-selection ListBox with empty selection disallowed. Each item has a required colour and optional disabled flag. The item identifier is derived from the normalised hexa representation. [C34](#source-c34)

The picker inherits collection focus/layout render state; items inherit applicable ListBoxItem interactive state and add the parsed colour. The public type does not expose the full generic ListBox configuration surface. Duplicate normalised colours therefore raise an identity issue even if the supplied strings differ. Keel should specify whether it rejects duplicates or gives each swatch a separate stable identity.

**Keel counterpart.** A level 4 listbox composition using the collection controller and colour adapter. The selected item projects `selected`; its displayed colour is not a state token. A scalar colour value and a collection item identity need an explicit mapping.

**Acceptance cases.** Grid/stack keyboard navigation reaches enabled items. Labels distinguish similar colours. Normalised duplicates are handled by the declared policy. Controlled value changes update the selected item without stealing focus. Removing the selected swatch leaves a defined value and focus outcome. Alpha participates in identity.

### ColorPicker

**Source contract.** ColorPicker synchronises one colour value across descendant colour controls. Its root surface is value/defaultValue, `onChange(Color)`, children and slot context. Children can receive the current colour. The source component is a provider composition and does not render a root DOM element or supply its own class/style/state selectors. A popup ColorPicker seen in starter examples adds a trigger, DialogTrigger/Popover or other layout around this value provider. [C35](#source-c35)

**Keel counterpart.** A shared colour-value controller or composition owner. It does not automatically need a `ui-color-picker` tag. A tag is justified when the product supplies a definite editor boundary, parts, form value, popup behaviour or independently attachable lifecycle. Keep selected colour, active editor mode and popup visibility separately owned.

**Acceptance cases.** Editing a channel, area, field or swatch updates the same accepted colour exactly once. Controlled refusal leaves every child on the accepted value. Colour-space conversion does not create feedback loops. Adding or removing a child releases subscriptions. Opening or closing an editor preserves the specified committed/draft policy.

## Control state projection register

The following names are React Aria's public selector names. They are evidence for Keel's mapping, not a proposal to rename the established `data-ui-*` contract. Boolean selectors are normally present when true and absent otherwise. Native semantics and ARIA must agree with any visual projection. [C04](#source-c04), [C05](#source-c05), [C06](#source-c06), [C07](#source-c07), [C08](#source-c08), [C09](#source-c09), [C10](#source-c10), [C11](#source-c11), [C12](#source-c12), [C13](#source-c13), [C14](#source-c14), [C15](#source-c15), [C16](#source-c16), [C17](#source-c17), [C18](#source-c18), [C19](#source-c19), [C20](#source-c20), [C21](#source-c21), [C22](#source-c22), [C23](#source-c23), [C24](#source-c24), [C25](#source-c25), [C26](#source-c26), [C27](#source-c27), [C28](#source-c28), [C29](#source-c29), [C30](#source-c30), [C31](#source-c31), [C32](#source-c32), [C33](#source-c33), [C34](#source-c34), [C35](#source-c35)

| Owner | Public selector suffixes or values |
| --- | --- |
| Button | hovered, pressed, focused, focus-visible, disabled, pending |
| Link | current, hovered, pressed, focused, focus-visible, disabled |
| ToggleButton | selected, hovered, pressed, focused, focus-visible, disabled |
| ToggleButtonGroup | orientation=horizontal/vertical, disabled |
| Checkbox and CheckboxButton | selected, indeterminate, hovered, pressed, focused, focus-visible, disabled, readonly, invalid, required |
| CheckboxField | selected, indeterminate, disabled, readonly, invalid, required |
| CheckboxGroup | disabled, readonly, required, invalid |
| Radio and RadioButton | selected, hovered, pressed, focused, focus-visible, disabled, readonly, invalid, required |
| RadioField | selected, disabled, readonly, invalid, required |
| RadioGroup | orientation=horizontal/vertical, disabled, readonly, required, invalid |
| Switch | selected, hovered, pressed, focused, focus-visible, disabled, readonly |
| SwitchField | selected, disabled, readonly, invalid, required |
| SwitchButton | Switch interaction flags plus invalid and required |
| TextField | disabled, invalid, readonly, required |
| Input and TextArea | hovered, focused, focus-visible, disabled, invalid |
| SearchField | empty, disabled, invalid, readonly, required |
| NumberField | disabled, readonly, required, invalid |
| Group | hovered, focus-within, focus-visible, disabled, invalid; source also writes readonly |
| Slider and SliderOutput | orientation=horizontal/vertical, disabled |
| SliderTrack and SliderFill | orientation=horizontal/vertical, disabled, hovered |
| SliderThumb | dragging, hovered, focused, focus-visible, disabled |
| DateField and TimeField | invalid, disabled, readonly, required |
| DateInput | hovered, focus-within, focus-visible, disabled, invalid |
| DateSegment | hovered, focused, focus-visible, placeholder, readonly, disabled, invalid, type |
| DatePicker and DateRangePicker | focus-within, focus-visible, disabled, readonly, invalid, required, open |
| Calendar and RangeCalendar | disabled, invalid |
| CalendarCell | hovered, pressed, selected, selection-start, selection-end, focused, focus-visible, disabled, outside-visible-range, outside-month, unavailable, invalid, today |
| ColorArea | disabled |
| ColorSlider | orientation=horizontal/vertical, disabled |
| ColorWheel and ColorWheelTrack | disabled |
| ColorThumb | dragging, hovered, focused, focus-visible, disabled |
| ColorField | disabled, invalid, readonly, required, channel=hex/channel name |
| ColorSwatchPicker and items | Applicable ListBox/ListBoxItem projections; not arbitrary ListBox configuration |
| Form, Label, Text, FieldError, ColorSwatch | No dedicated state-selector matrix in these components |
| ColorPicker | No root DOM element and therefore no root selector matrix |

### Mapping into Keel

Retain `data-ui-ready`, `data-ui-activity="idle|loading|working"`, `data-ui-result="none|success|error|cancelled"` and the token list in `data-ui-state`. A field's invalidity maps to `invalid`; an async submission failure maps to result `error`. Loading query data maps to activity `loading`; performing a mutation maps to `working`. These facts can coexist. A disabled or read-only value is an availability constraint, not an activity phase.

Use `checked` for native checkbox/radio/switch semantics, `mixed` for the checkbox's mixed presentation and `selected` for selection in toggle groups, calendars or swatch collections. Project `pressed` only for a live press gesture. Preserve `open` for actual popup visibility. The host derives `dirty`, `touched` and `stale` from a defined baseline and lifecycle; React Aria does not supply them as a universal field contract.

Use native `:hover`, `:focus`, `:focus-visible` and `:focus-within` where they express the required contract. If Keel requires cross-input normalisation beyond those pseudo-classes, propose explicit additional tokens and document their derivation. Do not hide drag sessions, range drafts, segment placeholders or calendar availability inside the existing activity/result enums. They are separate facts.

### Control hook counterparts

This register identifies behavioural units, not a requirement for one custom element per hook. State hooks describe ownership; Aria hooks bind that state to DOM semantics and event handling. The public symbol inventory must be checked against the pinned export files before choosing imports. [C36](#source-c36)

| Component family | Behaviour hooks | State or value units | Proposed Keel unit |
| --- | --- | --- | --- |
| Button and Link | useButton, useLink, usePress | Press session; host operation | Native-element adapter plus press machine only when needed |
| Toggle button and group | useToggleButton, useToggleButtonGroup, useToggleButtonGroupItem | useToggleState, useToggleGroupState | Toggle machine; group selection/focus controller |
| Checkbox and group | useCheckbox, useCheckboxGroup, useCheckboxGroupItem | useToggleState, useCheckboxGroupState | Native input adapter; optional group owner |
| Radio group | useRadioGroup, useRadio | useRadioGroupState | Exclusive selection/focus controller around native radios |
| Switch | useSwitch | useToggleState | Native switch adapter; optional side-effect owner |
| Text field and validation | useTextField, useField | Form validation state; native editing | Field association/validation service; preserve browser editing |
| Search | useSearchField | useSearchFieldState | Search editing/clear/submit machine |
| Number | useNumberField | useNumberFieldState | Edit-buffer and numeric commit machine |
| Slider | useSlider, useSliderThumb | useSliderState | Range value model plus gesture/focus controller |
| Date and time editors | useDateField, useDateSegment, useTimeField | useDateFieldState, useTimeFieldState | Shared segmented editor, date model and field adapters |
| Date pickers | useDatePicker, useDateRangePicker | useDatePickerState, useDateRangePickerState | Date/range owner coordinating editor, calendar and popup |
| Calendars | useCalendar, useRangeCalendar, useCalendarGrid, useCalendarCell, useCalendarHeading, useCalendarMonthPicker, useCalendarYearPicker | useCalendarState, useRangeCalendarState | Calendar navigation/selection controllers and part adapters |
| Colour area | useColorArea | useColorAreaState, Color | Two-axis colour adjustment controller |
| Colour channel | useColorSlider | useColorSliderState, Color | Slider gesture reuse plus channel adapter |
| Colour wheel | useColorWheel | useColorWheelState, Color | Hue gesture adapter plus shared value model |
| Colour field | useColorField | useColorFieldState; channel editing uses the source's number-field integration | Formatted editing controller plus colour model |
| Colour swatch | useColorSwatch | Color naming/formatting | Pure display utility and native markup |
| Colour picker | No corresponding standalone Aria hook required by the provider composition | useColorPickerState | Shared accepted-colour owner |



## Collections navigation overlays and specialist behaviour

This section audits the official documentation retrieved on 29 November 2026 and Adobe source at `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. React Aria facts and proposed Keel requirements are labelled separately. An unprefixed source export is not evidence that the exact feature was included in the latest published npm release. The package manifests at this revision identify React Aria Components as 1.22.1; release and experimental status must be assessed against the selected distribution.

### Shared collection contract

**React Aria contract.** A collection separates item identity, item data, rendered content and interaction state. Static child elements and dynamic `items` with a child render function use the same model. `id` is the item key; `textValue` supplies a text representation when rich content cannot be used directly for typeahead or announcements. `value` can retain the original object. Sections have their own identity, heading and child collection. `dependencies` invalidates cached dynamic item rendering. A React `key`, collection key and DOM `id` serve different purposes and should not be conflated. The source also retains the generic `Section` as deprecated; family-specific sections are the preferred surface. [Collections guide](https://react-aria.adobe.com/collections), [Collection source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Collection.tsx).

Selection uses `selectionMode` (`none`, `single`, `multiple`) and, where supported, `selectionBehavior` (`toggle`, `replace`). Collection APIs accept `selectedKeys` or `defaultSelectedKeys` as an iterable or the sentinel `"all"`; `onSelectionChange` receives `Selection`, a set of keys or `"all"`. `"all"` represents the selection policy, including items not yet loaded; it is not merely an enumeration of rendered keys. `disallowEmptySelection`, `disabledKeys`, escape handling and per-family action callbacks qualify this contract. `disabledBehavior="selection"`, where supported, disables selection without necessarily disabling actions or embedded controls. `disabledBehavior="all"` disables the item interaction. Selection, keyboard focus, hover and action are separate concepts. [Selection guide](https://react-aria.adobe.com/selection), [selection types](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-types/shared/src/selection.d.ts).

The shared `ItemRenderProps` exposes `isHovered`, `isPressed`, `isSelected`, `isFocused`, `isFocusVisible`, `isDisabled`, `selectionMode` and `selectionBehavior`. The first six have corresponding presence selectors. `selectionMode` projects as `data-selection-mode`; `selectionBehavior` is a render value without a promised selector. Collections with drag and drop add `allowsDragging`, `isDragging` and `isDropTarget`, with `data-allows-dragging`, `data-dragging` and `data-drop-target`. An inherited TypeScript field does not mean every family exposes every optional state in every configuration. [Shared item source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Collection.tsx).

**Keel requirement.** Define a reusable collection model, selection controller, focus controller and typeahead controller. Keep the host responsible for data and DOM structure. Stable keys must survive filtering, sorting, insertion, virtualisation and reconnection. A collection controller must accept a complete snapshot and reconcile removed, disabled and hidden items. It must not infer selected values from visible DOM alone. A custom element is useful for a complete listbox, menu or tree; the collection data structure and selection algorithms should also be available without an element.

**Acceptance assertions.** Verify empty collections; no selectable items; controlled selection refusal; duplicate and numeric keys; removal of the focused or selected item; selection outside the loaded page; modifier selection; typeahead during composition; RTL; nested component ownership; and selection with link or action activation. A selected item must not become focused merely because its appearance changed.

### Select

**React Aria contract.** Parts are `Select`, `Label`, `Button`, `SelectValue`, optional description and `FieldError`, `Popover`, and `ListBox` with its items and sections. The primary value API is `value`, `defaultValue`, `onChange`, with `selectionMode` defaulting to `single`. Single values are `Key | null`; multiple values are arrays of keys. Input accepts a readonly key array; change callbacks receive a mutable array. `selectedKey`, `defaultSelectedKey` and `onSelectionChange` remain deprecated single-value compatibility APIs in the pinned state implementation. `isOpen`, `defaultOpen` and `onOpenChange` control the popup. `shouldCloseOnSelect` defaults to true for single selection and false for multiple selection. Other behavioural inputs include `disabledKeys`, `allowsEmptyCollection`, `placeholder`, `isDisabled`, `isRequired`, `isInvalid`, `validate`, `validationBehavior`, `name`, `form`, `autoComplete` and focus/keyboard events. [Select documentation](https://react-aria.adobe.com/Select), [Select state source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/select/useSelectState.ts).

Root selectors are `data-focused`, `data-focus-visible`, `data-disabled`, `data-open`, `data-invalid` and `data-required`. `SelectValue` adds `data-placeholder`; its render data includes selected item content and objects, including multiple values. The component composes listbox semantics, label/error associations, popup focus and a hidden native select for form integration. Listbox item content remains subject to listbox restrictions. [Select component source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Select.tsx).

**Keel proposal.** Use level 1 native `<select>` for requirements it can satisfy. Rich presentation, multiple value chips, searchable popups or custom selection behaviour need a level 4 select controller. A wrapper custom element can coordinate native button, labelled popup, listbox and form representation. Do not remove the native option solely to provide a uniform tag name. Project `open`, `disabled`, `invalid` and `empty` through the established vocabulary; represent requiredness with native or ARIA semantics. Keep accepted selection separate from requested selection and from actual popup visibility.

**Acceptance assertions.** Verify form submission/reset and required validation in single and multiple modes; keys whose text labels differ; unknown or temporarily unloaded selections; closed-state typeahead; disabled entries; selection refusal; multiple selection without accidental dismissal; and correct focus after pointer, keyboard and outside dismissal.

### ComboBox

**React Aria contract.** Parts are `ComboBox`, `Label`, `Input`, optional `Group` and `Button`, `ComboBoxValue`, description, `FieldError`, `Popover`, and `ListBox`. The value API and deprecated single-selection aliases match Select. Query state is independent: `inputValue`, `defaultInputValue`, `onInputChange`. Collection inputs are `items` and `defaultItems`; controlled `items` means the application supplies the filtered collection. `defaultFilter` otherwise defaults to a locale-sensitive contains comparison. `menuTrigger` is `input`, `focus` or `manual`; `onOpenChange` reports openness and the trigger action. Unlike Select, the pinned ComboBox state intentionally does not support controlled `isOpen`/`defaultOpen`. `allowsCustomValue`, `allowsEmptyCollection`, `shouldFocusWrap`, `isReadOnly`, validation, form and disabled options complete the primary contract. `formValue` chooses `key` or `text`; custom-value mode always submits text. [ComboBox documentation](https://react-aria.adobe.com/ComboBox), [ComboBox state source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/combobox/useComboBoxState.ts).

Root selectors are `data-open`, `data-disabled`, `data-invalid`, `data-required`, `data-readonly` and `data-focused`. The implementation writes `data-focused` on the root even though `ComboBoxRenderProps` omits `isFocused`. Input and Group retain their own focus contracts. `ComboBoxValue` adds placeholder presentation for an empty value. The input retains DOM focus while option navigation uses virtual focus, and the component coordinates input editing, selection, popup visibility and announcements. [ComboBox component source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ComboBox.tsx).

**Keel proposal.** Level 4 composite with independently owned query and selected value. Preserve existing Keel request events and explicit controlled ownership. Add multiple selection, sections, rich options and custom values as separately specified features. Data loading remains a host or reusable asynchronous collection controller concern. Its activity projects as `data-ui-activity="loading"`; an empty result is `empty`, while a failed request is `data-ui-result="error"`. Neither condition alone describes whether a popup is open.

**Acceptance assertions.** Exercise IME composition; Enter without an active option; Escape and Tab; blur after pointer-down; an accepted query with refused selection; custom text; asynchronous results arriving out of order; selected labels arriving after keys; filtering that hides the selected item; native form reset; and multiple selected values with deletion and focus return.

### Autocomplete

**React Aria contract.** `Autocomplete` is a composition provider connecting an editable field with a collection. It has no mandatory root DOM element. Inputs are `inputValue`, `defaultInputValue`, `onInputChange`, `filter(textValue, inputValue, node)`, `disableAutoFocusFirst` and `disableVirtualFocus`. The collection supplies its own selection or action semantics. It can be combined with search fields and collection types rather than always imposing a combobox value. Virtual focus normally keeps typing focus in the input; disabling it makes the collection directly tabbable. There is no root render-state selector contract because the provider does not render a root. [Autocomplete documentation](https://react-aria.adobe.com/Autocomplete), [Autocomplete source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Autocomplete.tsx).

**Keel proposal.** Export an autocomplete behaviour that binds an input owner to a collection owner. Do not introduce a mandatory custom element for a provider with no intrinsic DOM semantics. A `<ui-autocomplete>` may be an optional composition owner if it does not create duplicate roles, selection or focus authorities. Its query, results and active item are separate values.

**Acceptance assertions.** Verify filtering after a collection update, empty results, stale result suppression, moving between actual and virtual focus, input composition, collection actions that keep or clear the query, and a removed active descendant. The input must never reference an unmounted option.

### ListBox

**React Aria contract.** Parts are `ListBox`, `ListBoxItem`, `ListBoxSection`, `Header`, label/description text slots, `SelectionIndicator`, and `ListBoxLoadMoreItem`. It supports static/dynamic collections, common selection, item actions and links, disabled items, empty state, drag and drop, and `layout="stack"|"grid"` with horizontal or vertical orientation. Additional options include `shouldFocusOnHover`, `shouldFocusWrap`, `shouldSelectOnPressUp`, `escapeKeyBehavior` and `renderEmptyState`. `ListBoxLoadMoreItem` takes `onLoadMore`, `isLoading` and `scrollOffset`; fetching is supplied externally. Options must not contain independent interactive descendants. Use GridList for rows with buttons or fields. [ListBox documentation](https://react-aria.adobe.com/ListBox).

Root render states are empty, focused, focus visible and drop target, plus layout and orientation. Items use the shared item states. Link behaviour depends on selection behaviour: replace mode separates selection from activation, including keyboard Space versus Enter. This cannot be implemented as an unconditional click handler. [ListBox source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ListBox.tsx).

**Keel proposal.** Level 4 listbox, reusing selection, navigation and typeahead. Map item selection to `selected` and virtual active-item styling to `highlighted`; do not equate them. A `ui-listbox` owner may enhance host-rendered options and sections. Virtualisation is a separate level 5 renderer contract.

**Acceptance assertions.** Verify single/multiple/none selection, toggle/replace semantics, link modifiers, disabled navigation, section boundaries, loading sentinels and no-results announcements. Reject or document unsupported nested interactive content. A scroll-triggered load must not recursively schedule repeated loads while the previous request is pending.

### Menu and submenus

**React Aria contract.** Parts are `MenuTrigger`, trigger, `Popover`, `Menu`, `MenuItem`, `MenuSection`, `SubmenuTrigger`, `Separator`, `Header`, text slots, `Keyboard`, `SelectionIndicator`, and `MenuLoadMoreItem`. Trigger modes include press, long press and context menu. MenuTrigger has controlled/uncontrolled open state. Menus expose collections, `onAction(key, value)`, `onClose`, selected keys, disabled keys, wrap and close-on-selection behaviour. Sections can own independent selection modes and selected keys. Item APIs include `onAction`, `isDisabled`, `shouldCloseOnSelect`, text/value identity and link properties. `SubmenuTrigger.delay` defaults to 200 ms. Shortcut text rendered by `Keyboard` does not itself register a keyboard shortcut. [Menu documentation](https://react-aria.adobe.com/Menu).

Menu root exposes `data-empty`. Items use shared focus, hover, press, selection and disabled states; submenu items add `data-has-submenu` and `data-open`. Submenus own expansion paths and pointer transit behaviour, rather than treating each popup as an unrelated menu. [Menu source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Menu.tsx), [menu trigger state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/menu/useMenuTriggerState.ts).

**Keel proposal.** Level 4. Extend the current simple action-menu contract explicitly for links, checkable items, independently selected sections, submenus and context-menu positioning. Each menu tree has one open-path owner; submenus may have small local machines, with explicit parent messages. A menu is an action/option interface, not the default semantic container for ordinary page navigation.

**Acceptance assertions.** Verify first/last focus on opening, typeahead, disabled items, one action per press, selection without dismissal, section-local radio selection, context-menu coordinates, RTL submenu keys, pointer passage into a submenu, nested Escape, outside dismissal, and a removed parent while a child is open.

### GridList

**React Aria contract.** Parts are `GridList`, `GridListItem`, `GridListSection`, `GridListHeader`, `GridListLoadMoreItem`, optional selection checkbox/drag button slots and text descriptions. It supports rows with interactive descendants, common collection selection/actions/links, empty content, drag and drop, grid/stack layout and orientation. `keyboardNavigationBehavior` chooses `arrow` or `tab` for internal controls. Per item, `focusMode` chooses `row` or `child`, and `allowsArrowNavigation` qualifies tab navigation. `disabledBehavior`, `disallowTypeAhead`, escape behaviour and press-up selection refine the collection contract. [GridList documentation](https://react-aria.adobe.com/GridList).

Root states match ListBox. Items add `isFocusVisibleWithin`/`data-focus-visible-within` to shared item state. Selected row, focused row and focused child remain distinct. Sections/header elements and loading sentinels are collection parts rather than ordinary options. [GridList source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/GridList.tsx).

**Keel proposal.** Level 4 with one navigation owner coordinating row and child focus. Do not retrofit interactive descendants into the listbox contract. Child controls retain their own activation and input machines; the parent only handles navigation keys that belong to the gridlist.

**Acceptance assertions.** Verify arrow and Tab modes, rows with zero/one/multiple focusable children, a disabled selectable row whose action remains available under selection-only disabling, checkbox selection, drag handles, child text editing, row removal and focus recovery, and no double activation from a child button bubbling to a row action.

### Table and column resizing

**React Aria contract.** Parts are `Table`, `TableHeader`, `Column`, `TableBody`, `Row`, `Cell`, `TableFooter`, `ResizableTableContainer`, `ColumnResizer`, `TableLoadMoreItem`, selection checkbox/drag button slots and hierarchical expansion controls. Table combines selection, row actions, `sortDescriptor` and `onSortChange`, disabled behaviour, keyboard navigation, drag and drop, and `expandedKeys`/`defaultExpandedKeys`/`onExpandedChange` with `treeColumn`. `Row.hasChildItems` represents unloaded descendants. Column options include `allowsSorting`, `isRowHeader`, `textValue`, width/default/min/max widths, `focusMode` and `allowsArrowNavigation`. Cells support `colSpan`, focus mode and navigation policy. Resize callbacks emit `Map<Key, ColumnSize>` at start, change and end. TableLoadMoreItem also supports `direction="start"|"end"`. Sorting callbacks request a new order; the host supplies reordered data. [Table documentation](https://react-aria.adobe.com/Table).

State belongs to individual parts. Columns expose hovered, pressed, focused, focus visible, allows sorting, sort direction and resizing. Resizers expose hovered, focused, focus visible, resizing and `data-resizable-direction`. Body exposes empty/drop-target. Rows use shared item states plus focus-visible-within, expansion, child presence and level. Cells expose focus/press/hover, row selection/disabled state, focus-visible-within-row, tree-column, expansion, child presence and level. Table root exposes focus/focus-visible/drop-target. These are not interchangeable root flags. [Table source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Table.tsx).

**Keel proposal.** Keep a static semantic table at levels 1–2. Sorting, selection, tree expansion and resizing are level 4 behaviours. Virtualised rendering belongs at level 5. Separate the host-owned row data from selection, sort request, expansion and resize lifecycles. Resize effects own pointer capture, measurement and temporary width writes; accepted widths remain configurable. The `selected` token belongs to rows/cells as specified; sort direction needs an explicit structural attribute, not a free-form addition to result state.

**Acceptance assertions.** Verify header associations, row-header announcements, grouped columns, spans, nested focusable cells, horizontal and vertical navigation, selection versus row action, sorting while a row is focused, controlled width refusal, resize boundaries and RTL, keyboard resizing, hierarchical rows, top/end loading, and retention of focused rows under virtualisation.

### Tree

**React Aria contract.** Parts are `Tree`, `TreeItem`, `TreeItemContent`, `TreeSection`, `TreeHeader`, `TreeLoadMoreItem`, expansion button, selection checkbox and drag button slots. It supports key-based selection, expansion, dynamic hierarchy, item actions/links, embedded controls, disabled behaviour and drag and drop. `expandedKeys`, `defaultExpandedKeys`, `onExpandedChange` are separate from selected keys. Items require `textValue`; `hasChildItems` advertises children not yet loaded. Item `focusMode` is `row` or `child`, and `allowsArrowNavigation` qualifies navigation. The documentation labels sections alpha even though their symbols are exported without an `UNSTABLE_` prefix. [Tree documentation](https://react-aria.adobe.com/Tree).

Root render state includes empty, focused, focus-visible, selection mode, allows dragging and drop target. Items add `data-expanded`, `data-has-child-items`, `data-level` and `data-focus-visible-within` to shared item state. Load-more items expose their level. Expansion, selection, focus and loading are independent. [Tree source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Tree.tsx).

**Keel proposal.** Level 4. The current tree contract needs separate requirements for multiple selection, row controls, asynchronous children and reparenting. Use an expansion controller and hierarchical collection model; keep selection and navigation events distinct. Preserve the existing `expanded` and `selected` tokens. The parent must explicitly define where focus moves if a focused branch collapses or disappears.

**Acceptance assertions.** Verify left/right expansion in RTL, moving to parent/child, collapse with focus inside, lazy children, disconnected branches, disabled ancestors, selected descendants hidden by collapse, keyboard drag reparenting, cycle prevention, and maintaining expansion when a filtered tree is restored.

### NavigationTree

**React Aria contract.** NavigationTree reuses Tree internally but exposes a deliberately narrower navigation API. Parts are `NavigationTree`, `NavigationTreeItem`, `NavigationTreeItemContent`, `NavigationTreeSection` and `NavigationTreeHeader`. `selectedRoute` is matched to item `href`; expansion is controlled/uncontrolled by keys. The public type omits selection mode/selected keys, selection change, selection behaviour, drag and drop, row actions and several generic Tree controls. Internally it uses no selection and Tab-oriented child navigation. Item state adds `isCurrent`/`data-current` and `isCurrentAncestor`/`data-current-ancestor`; item content carries the same navigation state. [NavigationTree documentation](https://react-aria.adobe.com/NavigationTree), [NavigationTree source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/NavigationTree.tsx).

**Keel proposal.** A hierarchical navigation composition may share the tree model and expansion controller, while keeping route state in the router/host. Use the `current` token for the active route. An ancestor marker needs a separate named structural/state proposal; do not overload `selected`. Simple nested navigation can remain a semantic list with disclosure controls; choose a tree interaction only when its keyboard contract is required.

**Acceptance assertions.** Verify route changes while focus is elsewhere, a current route in a collapsed branch, modified-click/new-tab behaviour, ancestor highlighting, duplicate or unmatched route values, and scroll-to-current behaviour that does not scroll the entire page unexpectedly.

### TagGroup

**React Aria contract.** Parts are `TagGroup`, `Label`, `TagList`, `Tag`, optional description and a `Button` in the `remove` slot. TagGroup owns selection and `onRemove(Set<Key>)`; TagList owns the rendered collection and `renderEmptyState`. Tags provide stable IDs, `textValue`, disabled/action/link behaviour. `onRemove` requests removal; the host updates the collection. List states are empty, focused and focus-visible. Tags use shared item state and `allowsRemoving`/`data-allows-removing`. The components coordinate focus after removal and expose keyboard removal alongside the explicit remove control. [TagGroup documentation](https://react-aria.adobe.com/TagGroup), [TagGroup source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TagGroup.tsx).

**Keel proposal.** Static visual tags are level 2 content. Interactive, selectable or removable groups are level 4. Reuse collection selection and navigation. Keep removal as a request with host-owned item mutation. A selected tag is not a checked form input unless the surrounding field explicitly gives it that role and serialisation contract.

**Acceptance assertions.** Verify deletion of first/last/only tag, multi-tag deletion, refused removal, links with remove buttons, disabled tags, selection after removal and controlled focus recovery when rendering is delayed.

### Tabs

**React Aria contract.** Parts are `Tabs`, `TabList`, `Tab`, optional `TabPanels`, `TabPanel` and `SelectionIndicator`. `selectedKey`, `defaultSelectedKey`, `onSelectionChange`, `disabledKeys`, `isDisabled`, `orientation` and `keyboardActivation` define interaction. Automatic keyboard activation is the React Aria default; manual activation is available. Dynamic lists and panels use collection APIs. Tabs may be links. `TabPanel.shouldForceMount` retains inactive panels; retained panels become inert and require appropriate visual styling. Root and list expose orientation. Tabs expose hover, press, selection, focus, focus-visible and disabled state. Panels expose focus/focus-visible, `data-inert`, `data-entering` and `data-exiting`. [Tabs documentation](https://react-aria.adobe.com/Tabs), [Tabs source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Tabs.tsx).

**Keel proposal.** Level 4. Preserve Keel's established manual-activation default and mounted-panel policy unless the product contract deliberately changes them. The audit records React Aria's alternatives; it does not silently change Keel defaults. Add animated panel presence as a separate lifecycle if required. Focus can move to a tab while committed selection remains elsewhere in controlled/manual mode.

**Acceptance assertions.** Verify orientation and RTL, manual versus automatic activation, disabled tabs, controlled selection refusal, removal of selected/focused tabs, panel state retention, a force-mounted hidden panel containing focusable controls, interrupted entry/exit animations and link navigation semantics.

### Breadcrumbs

**React Aria contract.** Parts are `Breadcrumbs`, `Breadcrumb` and `Link`. Breadcrumbs accepts static/dynamic items, dependencies, group disabling and `onAction(Key)`. The last item is the current location, and item render state exposes `isCurrent`/`data-current` and `isDisabled`/`data-disabled`. Links retain link semantics and native navigation. The component renders a labelled ordered list. It does not itself create a `<nav>` landmark; a host may wrap it in one. The current item is disabled for link activation. [Breadcrumbs documentation](https://react-aria.adobe.com/Breadcrumbs), [Breadcrumbs source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Breadcrumbs.tsx).

**Keel proposal.** Level 2 semantic composition: labelled `<nav>`, ordered list and anchors, with `aria-current` on the current page. No custom element is necessary for a static trail. Overflow collapsing or dynamic expansion is a separate behaviour with its own owner.

**Acceptance assertions.** Verify a single-item trail, correct current-page semantics, decorative separator hiding, meaningful labels for several navigation landmarks, link modifiers and overflow keyboard access if an overflow control is added.

### Dialog and Modal

**React Aria contract.** `DialogTrigger` owns open state and connects a trigger to an overlay. `ModalOverlay` supplies the backdrop/modality boundary; `Modal` is the content container and may create the overlay automatically when used alone. `Dialog` supplies dialog semantics, title association through `Heading slot="title"`, and a `close` render function. Dialog role is `dialog` or `alertdialog`. Overlay APIs include `isOpen`, `defaultOpen`, `onOpenChange`, `isDismissable` (false by default), `isKeyboardDismissDisabled` (false), `shouldCloseOnInteractOutside`, entry/exit state and `onEnter`/`onExit` callbacks that may return animation-completion promises. `Dialog.isEntering` delays focus movement until entry animation completion. The pinned source also exposes `restoreFocus` as a boolean, element ref or callback receiving modality and default target; this was absent from the retrieved Markdown table. [Modal documentation](https://react-aria.adobe.com/Modal).

Modal and overlay expose `data-entering` and `data-exiting`; Dialog itself does not invent a separate `data-open` selector. Focus containment/restoration, outside-content hiding, scroll locking, nesting and accessible naming form part of the interaction. The responsibilities are divided across trigger, overlay and dialog, rather than represented by a single component's boolean. [Modal source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Modal.tsx), [Dialog source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Dialog.tsx).

**Keel proposal.** Prefer a native `<dialog>` at level 3 with the browser owning actual modality. Keep Keel's initial-focus and explicit invoker policies. A custom element may own enhancement around the native dialog. If animated presence is added, model requested opening, actual browser visibility and animation phase separately. Do not add a second focus trap around a correctly functioning native modal. Public `open` describes actual visibility; loading a dialog's content uses the separate activity axis.

**Acceptance assertions.** Verify initial focus, nested dialogs, child popup Escape, opener removal, pointer focus restoration, backdrop press-and-release, long content, labelled alertdialogs, scroll lock restoration, interrupted animations, disconnect during opening, and dismissal while asynchronous content loads.

### Popover

**React Aria contract.** Popover positions an overlay relative to a trigger and can contain Dialog, Menu, ListBox or other content. It accepts controlled/uncontrolled openness; `triggerRef`; `placement`, `offset` (8), `crossOffset` (0), `containerPadding` (12), `shouldFlip` (true), `shouldUpdatePosition`, `boundaryElement`, `maxHeight`, `scrollRef`, `arrowRef` and `arrowBoundaryOffset`; `getTargetRect` supports point or selection-based positioning. Behaviour options include `isNonModal`, `isKeyboardDismissDisabled`, `shouldCloseOnInteractOutside` and `shouldSkipAnimation`. `OverlayArrow` receives positioning context. `restoreFocus` accepts a boolean, element ref or callback; it is present in pinned source but absent from the retrieved Markdown API table. `UNSTABLE_portalContainer` is deprecated in favour of the portal provider. [Popover documentation](https://react-aria.adobe.com/Popover), [Popover source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Popover.tsx).

Public selectors are `data-placement`, `data-trigger`, `data-entering` and `data-exiting`. Resolved placement can differ from requested placement after collision handling. The component computes `--trigger-width` and `--trigger-anchor-point`; available geometry also constrains positioning styles. The semantic role belongs to content, not to the fact that content floats.

**Keel proposal.** Level 3 native popover enhancement for ordinary floating content; level 4 when a menu/listbox/composite controller is attached. Preserve DOM ancestry and external styling. Positioning is a reusable service with one observer/listener lifetime per active surface. New features such as custom target rectangles require an explicit geometry contract. Keep `open` independent of entry/exit presentation.

**Acceptance assertions.** Verify viewport collisions, logical alignment in RTL, trigger resize/removal, nested scrolling, zoom/visual viewport changes, pointer opening without stealing focus, focus dismissal rules, nested popovers, and cleanup of geometry writes after close or destroy.

### Tooltip

**React Aria contract.** `TooltipTrigger` connects a trigger to `Tooltip`; `OverlayArrow` is optional. Trigger APIs are `isDisabled`, `isOpen`, `defaultOpen`, `onOpenChange`, `delay` (1500 ms), `closeDelay` (500 ms), `trigger="hover"|"focus"` and `shouldCloseOnPress` (true). The default hover trigger also opens for keyboard focus. Trigger state coordinates a shared warm-up/cooldown policy and can skip animations when moving quickly between tooltips. Tooltip accepts placement/collision options, triggerRef and entry/exit state; its selectors are `data-placement`, `data-entering`, `data-exiting`. TooltipTrigger's Markdown API table was empty in the retrieved documentation; the inherited source interface supplies these exact defaults. [Tooltip documentation](https://react-aria.adobe.com/Tooltip), [Tooltip state source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/tooltip/useTooltipTriggerState.ts), [Tooltip component source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Tooltip.tsx).

**Keel proposal.** Level 3 enhancement. Preserve existing Keel text-only tooltip semantics and its deliberate timings unless changed explicitly. Treat warm-up sharing as an optional coordinator policy rather than a reason for an implicit global singleton. Delay timers belong to the attachment; focus/hover termination invalidates pending opens. Tooltip content is descriptive and does not take focus.

**Acceptance assertions.** Verify immediate focus opening, delayed pointer opening, touch suppression, transit to the tooltip, Escape suppression until the initiating interaction ends, trigger removal, old timer delivery after reconnect, existing `aria-describedby` tokens and no focusable children.

### PreviewTrigger

**React Aria contract.** PreviewTrigger opens a non-modal Popover through hover, focus or long press, and allows interactive content. APIs include open-state control, disabling, `delay` (600 ms) and `closeDelay` (200 ms). It reuses tooltip trigger timing but adapts it to overlay state. The provider sets `isNonModal`, trigger/popup references, a `PreviewTrigger` trigger name and animation-skipping state on Popover. It has no standalone root state selector contract. [PreviewTrigger documentation](https://react-aria.adobe.com/PreviewTrigger), [PreviewTrigger source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/PreviewTrigger.tsx).

**Keel proposal.** A level 4 preview interaction combines delayed trigger activation with non-modal overlay interaction. Keep it separate from Tooltip because focusable content changes the keyboard, dismissal and pointer-transfer contract. It may be a behaviour rather than a new semantic custom element.

**Acceptance assertions.** Verify moving from trigger to preview, Tab access to preview controls, long-press cancellation, ordinary link activation on the trigger, opening another preview during warm-up, Escape and focus return, and dismissal when both trigger and content lose their qualifying interaction.

### Sheet

**React Aria contract.** Parts are `SheetTrigger`, `SheetOverlay`, `SheetBackdrop`, `Sheet`, and `SheetContent`. SheetOverlay supports open-state control, `position` (`bottom`, `top`, `left`, `right`, `start`, `end`, `center`), `swipeDirection`, `snapPoints`, `preventDismissal` and outside-interaction filtering. Snap-point numbers are pixels; percentage strings are relative to sheet size. The first point is the initial position. Sheet and backdrop accept swipe-animation names/ranges; Sheet adds `stackAnimation` and `overscrollPadding`. SheetContent has dialog/alertdialog semantics. Render state includes position, swipe direction, stack index, descendant presence, expansion and inherited modal presence state. Selectors include `data-position`, `data-swipe-direction`, `data-stack-index`, `data-has-descendants`, `data-expanded`, `data-entering` and `data-exiting`. [Sheet documentation](https://react-aria.adobe.com/Sheet), [Sheet source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Sheet.tsx).

**Keel proposal.** Keep a drawer without gestures as the existing dialog composition. Swipe, snap and stacked sheets require a level 4 gesture controller and measured geometry. The pinned source maintains a module-level sheet stack and writes document-level `timeline-scope`; Keel should explicitly own the document scope and restore shared styles without replacing another owner's values. This is a source integration observation, not evidence of a tested browser defect. Do not require consumers to understand animation-timeline implementation details to use a sheet.

**Acceptance assertions.** Verify snap points after resize, drag cancellation, scroll-versus-swipe arbitration, nested sheets, right-to-left start/end, reduced motion, dismissal prevention, keyboard Escape, focus containment, disconnection while swiping, and operation without scroll-driven animation support.

### Disclosure and DisclosureGroup

**React Aria contract.** Disclosure composes a trigger button, typically within a heading, and `DisclosurePanel`. APIs are `isExpanded`, `defaultExpanded`, `onExpandedChange`, `isDisabled` and identity for group membership. Panel role is `group` or `region`. DisclosureGroup coordinates `expandedKeys`, `defaultExpandedKeys`, `onExpandedChange`, `allowsMultipleExpanded` and group disabling. Root Disclosure selectors are expanded, disabled and focus-visible-within; Panel exposes focus-visible-within; the group exposes disabled state. A closed panel's presence and accessibility must be managed independently of how it is animated. [Disclosure documentation](https://react-aria.adobe.com/Disclosure), [DisclosureGroup documentation](https://react-aria.adobe.com/DisclosureGroup), [Disclosure source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Disclosure.tsx).

**Keel proposal.** Use native `<details>/<summary>` where its contract satisfies the requirement. Add a level 3 observer/controller for controlled state or coordinated groups only when needed. A fully custom trigger/panel composition is level 4. `expanded` is the existing public state token; closing must not leave hidden controls in sequential keyboard navigation. Single-expanded groups and required-one-open policies are separate rules; do not infer the latter from `allowsMultipleExpanded=false`.

**Acceptance assertions.** Verify controlled refusal, one/multiple expanded panels, a disabled open disclosure, nested headings, focus inside a collapsing panel, dynamic removal, native toggle reconciliation and panel accessibility during exit animation.

### Toolbar

**React Aria contract.** Toolbar coordinates focus among child controls and exposes `orientation` (horizontal default), projected as `data-orientation`. Buttons, toggle groups and other supported controls keep their own state and semantics. The toolbar requires an accessible name when needed to distinguish it from other toolbars. Its behaviour changes navigation through controls; it does not create a command-state store. [Toolbar documentation](https://react-aria.adobe.com/Toolbar), [Toolbar source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Toolbar.tsx), [toolbar behaviour source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/toolbar/useToolbar.ts).

**Keel proposal.** A visual row of controls can remain level 2. Use a level 4 toolbar focus behaviour when implementing the toolbar keyboard pattern. Its custom element is an optional lifecycle boundary; buttons remain native elements or existing enhanced components.

**Acceptance assertions.** Verify arrow navigation in both orientations and RTL, disabled controls, nested toggle groups, child inputs that need arrow keys, insertion/removal of the focused control and a single coherent Tab entry/exit route.

### ProgressBar Meter and Separator

**React Aria contract.** ProgressBar exposes `value`, `minValue` (0), `maxValue` (100), `valueLabel`, `formatOptions` (percent by default) and `isIndeterminate`. Its render data is `percentage`, `valueText` and `isIndeterminate`; indeterminate styling is documented through absence of `aria-valuenow`, not a `data-indeterminate` attribute. Meter exposes the same numeric/formatting inputs and percentage/valueText without indeterminate mode. It represents a measurement, not operation progress. Label is a composed part. Separator exposes `orientation` (horizontal) and `elementType`, with semantics supplied by the separator hook. [ProgressBar documentation](https://react-aria.adobe.com/ProgressBar), [Meter documentation](https://react-aria.adobe.com/Meter), [Separator documentation](https://react-aria.adobe.com/Separator), [progress source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ProgressBar.tsx).

**Keel proposal.** Prefer native `<progress>`, `<meter>` and `<hr>` with level 1 styling when they meet the visual and semantic contract. A custom element is not required to format a value. If a controller observes asynchronous progress, the operation owner publishes progress; the presentation must not own a second job lifecycle. `loading` or `working` describes the owning operation, not every numerical indicator. A meter's low value is not an error unless the application defines that meaning.

**Acceptance assertions.** Verify value bounds, zero-range handling, accessible naming, indeterminate omission of value-now, locale-specific number text, non-percent value labels and separator orientation. Do not announce every high-frequency numerical update through an additional live region by default.

### FileTrigger and DropZone

**React Aria contract.** FileTrigger connects its child trigger to a native file input. Inputs are `acceptedFileTypes`, `allowsMultiple`, `acceptDirectory`, `defaultCamera="user"|"environment"`, and `onSelect(FileList | null)`. It has no presentation-state selector contract. DropZone supports disabling, hover events, `getDropOperation(types, allowedOperations)`, `onDrop`, `onDropEnter`, `onDropMove`, `onDropExit` and `onDropActivate`. It integrates an accessible drop control and clipboard paste handling. States are hovered, focused, focus-visible, drop-target and disabled. File selection and dropping provide files/items; they do not implement upload progress or persistence. [FileTrigger documentation](https://react-aria.adobe.com/FileTrigger), [DropZone documentation](https://react-aria.adobe.com/DropZone), [FileTrigger source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/FileTrigger.tsx), [DropZone source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DropZone.tsx).

**Keel proposal.** File input enhancement is level 3; accessible drag-and-drop reception is level 4. Use the native file input as the browser authority. A separate upload controller can publish `working`, result and progress. File-type filtering is an interaction aid; the accepting application remains responsible for validating what it consumes.

**Acceptance assertions.** Verify cancellation, reselecting the same file, directory selection, capture preferences, multiple files, disabled triggers, keyboard drop access, paste, rejected operations, drag leave into a child, and disconnect while native selection is open. Do not treat a cancelled chooser as a failed upload.

### Drag and drop

**React Aria contract.** `useDragAndDrop` composes drag/drop support for supported collections. It accepts `getItems(keys, items)`, `getAllowedDropOperations`, `acceptedDragTypes`, `getDropOperation`, `shouldAcceptItemDrop`, disabled state, drag start/move/end, drop enter/exit/activate, and the distinct handlers `onInsert`, `onItemDrop`, `onRootDrop`, `onReorder`, `onMove`, `onDrop`. A supplied `onDrop` overrides specialised drop handlers. `onReorder` moves between items within the same parent; `onMove` can also move onto another item or between tree parents. Rendering hooks provide drag previews and `DropIndicator`; a custom drop-target delegate maps coordinates to collection targets. The collection receives the returned `dragAndDropHooks`, which must remain associated with its owner. [Drag-and-drop implementation](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/useDragAndDrop.tsx).

Data-transfer types distinguish text, file and directory items. Accepted operations are copy, move, link or cancellation. Keyboard and screen-reader interaction are part of the contract, as are eligible target navigation and cancellation. Root targets and item targets differ; item targets include a key and position (`before`, `on`, `after`). DropIndicator exposes `isDropTarget`/`data-drop-target`. [DragAndDrop source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DragAndDrop.tsx), [drag-and-drop shared types](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-types/shared/src/dnd.d.ts).

**Keel proposal.** Model a drag session independently from the collection. A flat machine can have idle, dragging, dropping and finished/cancelled outcomes with operation identity. Source collection, target collection and host data update are separate owners. Emit a request containing source keys, target key/position and operation. Do not remove source data until the accepted move contract says to do so. Add `dragging` and `drop-target` to the DOM vocabulary only as explicit extensions; they are absent from the current token set.

**Acceptance assertions.** Verify external files/text, unsupported types, copy versus move, cancellation, reordering the selected group, reparenting, stale target removal, target refusal, keyboard-only operation, screen-reader announcements, cross-document boundaries and cleanup of previews, indicators, capture and listeners.

### Toast

**React Aria contract.** The pinned barrel exports `UNSTABLE_ToastRegion`, `UNSTABLE_ToastList`, `UNSTABLE_Toast`, `UNSTABLE_ToastContent`, `UNSTABLE_ToastStateContext` and `UNSTABLE_ToastQueue`. Documentation aliases them to short names. Region receives a `ToastQueue<T>` and either a toast render function or children containing ToastList. Toast receives a queued item; content uses title/description slots and a close button slot. Region exposes visible toasts, hover, focus and focus-visible; Toast exposes its item and focus states. ToastContent accepts HTML attributes. The retrieved Markdown has empty API tables for these types; source fills the gaps. [Toast documentation](https://react-aria.adobe.com/Toast), [Toast component source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Toast.tsx).

Queue methods are `add(content, {timeout, onClose})`, `close(key)`, `clear()`, `pauseAll()`, `resumeAll()`, `subscribe(listener)` and `visibleToasts`. Options include `maxVisibleToasts` and `wrapUpdate`. The direct `ToastQueue` constructor defaults to unlimited visible toasts, whereas `useToastState` defaults to one. These are different defaults. The queue holds state outside React and does not impose success/error visual variants. [Toast state source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/toast/useToastState.ts), [toast accessibility source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/toast/useToast.ts).

**Keel proposal.** Preserve the existing explicit toast-store lifetime, visible cap, pause reasons, persistence policy for errors/actions and host rendering. A store is not a custom element; the viewport may be one. Each notification has a lifecycle while the queue owns admission and ordering. Informational result `success` is not equivalent to a toast visual kind. A toast must not be the only durable record of an important failure.

**Acceptance assertions.** Verify queue overflow, timer start on visibility, simultaneous hover/focus/document-hidden pause reasons, close versus timeout races, repeated dismissal, action activation, destroyed store timers, new subscribers, live-region duplication and focus restoration after dismissing a focused toast.

### Virtualizer and layouts

**React Aria contract.** Virtualizer wraps supported collection components and accepts a layout instance or constructor, `layoutOptions` and `shouldObserveItemSize`. It changes rendering/measurement while collections retain semantics and state. Exports include `ListLayout`, `GridLayout`, `WaterfallLayout`, `TableLayout`, abstract `Layout`, `LayoutInfo`, `Point`, `Rect`, `Size` and layout options. ListLayout has orientation, row/header/loader sizes or estimates, gap/padding, drop-indicator thickness, `anchorTo="end"` and `scrollEndThreshold`. Grid and waterfall layouts control item sizes, spacing, columns and margins. TableLayout supports measured/fixed row/header sizes and column widths. Custom layouts define positions and visible regions through the layout protocol. [Virtualizer documentation](https://react-aria.adobe.com/Virtualizer), [Virtualizer source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Virtualizer.tsx).

**Keel proposal.** Level 5 specialist renderer. It is not a transparent enhancement of arbitrary existing DOM if it must create, recycle or remove rows. That crosses the present Keel rule that controllers do not render or move children. Define a separate renderer adapter rather than weakening every behaviour contract. Keep collection identity and focus persistence independent of mounted nodes. CSS controls visual tokens; measured geometry and layout calculations remain renderer inputs/results.

**Acceptance assertions.** Verify focus retention outside the visible range, scrolling to an offscreen key, variable heights, resize, section headers, sticky table headers, RTL, selection across unloaded items, assistive-technology row positions/counts, start/end loading, appended streaming content while anchored, and preserving the user's position when they deliberately scroll away from the end.

### TokenField

**React Aria contract.** Parts are `TokenField`, `Label`, `TokenInput` and `Token`. It edits interleaved text and atomic tokens using a `TokenFieldValue`, rather than a string or selected-key set. Value is controlled/uncontrolled with `value`, `defaultValue`, `onChange`. Other inputs include `allowsNewlines`, `isDisabled`, `isReadOnly`, role (`textbox`, `searchbox`, `combobox`), `onSubmit`, clipboard events, focus/keyboard behaviour and description. TokenInput renders token segments through a child function; Token receives a segment. Root selectors are disabled/readonly; input adds hover, focus, focus-visible; tokens expose selected/disabled. [TokenField documentation](https://react-aria.adobe.com/TokenField), [TokenField component source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TokenField.tsx).

`TokenFieldValue` stores text/token segments and a selected range. It supports caret/range updates, range replacement, segment insertion, deletion by boundary, slicing, text conversion, undo/redo and edit coalescing. A text segment carries text; a token carries text and optional typed value. The state also tracks composition. This is an editor document model, not a collection with decorative chips. [TokenFieldValue source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/tokenfield/TokenFieldValue.ts), [TokenField state source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/tokenfield/useTokenFieldState.ts).

**Keel proposal.** Level 5 specialist editor with a separately specified value model, selection model and rendering contract. A custom element can host it, but the model must be reusable independently. Plain tags plus an input remain a simpler level 4 composition when inline mixed editing is unnecessary. Define form serialisation explicitly; do not assume the contenteditable surface submits like an input.

**Acceptance assertions.** Verify IME, token boundaries, grapheme and word deletion, bidirectional text, undo/redo grouping, cut/copy/paste, replacing a mixed selection, read-only token focus, multiline Enter versus submission, controlled value rejection, selection restoration after render and asynchronous mention suggestions.

### State projection and ownership findings

The audited components do not share a single universal `loading`, `idle` or `error` flag. They expose interaction, validation, selection, disclosure, geometry and presence states on different parts. Data fetching is often supplied through `useAsyncList` or an application data layer. Keel should preserve its four public surfaces: `data-ui-ready`, `data-ui-activity`, `data-ui-result` and token-valued `data-ui-state`. Each is a projection of the responsible owner.

| React Aria observation | Keel projection or design decision |
| --- | --- |
| `isOpen` or actual native overlay visibility | Existing `open` token, based on actual visibility |
| `isExpanded` | Existing `expanded` token on the owning item/disclosure |
| `isSelected` | Existing `selected` token, distinct from focused/highlighted |
| Virtual active descendant | Existing `highlighted` token on the active item |
| `isInvalid` | Existing `invalid` token and correct native/ARIA validity semantics |
| Empty collection/value | Existing `empty` token; it can coexist with loading or error |
| Async load in progress | Existing activity `loading`, owned by the data operation |
| Mutation/upload in progress | Existing activity `working`, owned by that operation |
| Request failure | Existing result `error`; not every invalid field is a failed request |
| Disabled/read-only | Existing `disabled`/`readonly` tokens plus behaviour/semantics |
| `isCurrent` | Existing `current` token plus the appropriate `aria-current` value |
| Entering/exiting, dragging/drop target, resizing | Explicit extension proposal; do not force these into activity/result |
| Orientation, layout, placement, hierarchy level, sort direction | Structural attributes with finite contracts; not result states |
| Hover, focus, focus-visible, focus within | Prefer native pseudo-classes where they express the required state; define projections for virtual focus or cross-part state deliberately |
| `hasChildItems`, `allowsSorting`, `allowsRemoving` | Capability/structure, not a transient lifecycle result |

**Keel requirement.** Machine states need not use the public CSS vocabulary verbatim. Internal states model legal events and effect lifetimes. Public attributes describe observable presentation. For example, a closed combobox can have stale data; an open dialog can be loading; a selected row can also be disabled. Independent axes must not be collapsed into a single mutually exclusive `data-state` enumeration. Every JavaScript behaviour still needs an explicit owner, flat events, transitions, effects and cleanup.

### Source and validation boundaries

This is a documentation and source audit. No browser or assistive-technology conformance run was performed for this section. Acceptance assertions define the Keel verification work; they are not claims that those tests have already passed. The pinned source includes tests that can inform scenarios, but React tests cannot establish a new custom-element implementation's correctness.

The retrieved Markdown omits some render-prop tables, inherited APIs and experimental type tables. Pinned interfaces, exported symbols, selectors and state implementations supply missing detail. Source findings must retain their revision. A current documentation example can use a wrapper component with additional props; wrapper APIs must not be attributed to the underlying React Aria primitive.


## Hooks and platform contracts

### Audit boundary

React Aria Components supplies rendered component parts. React Aria hooks supply behaviour, accessibility properties and event bindings. React Stately supplies React state hooks and data structures used by those behaviours. These are three related API surfaces. A component audit is incomplete if it records only the rendered parts. [H01](#source-h01), [H02](#source-h02), [H03](#source-h03)

The source inventory in this section is pinned to Adobe commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Its manifests declare `react-aria` 3.53.1 and `react-stately` 3.51.0. These are source snapshot versions, not a claim about the latest package published to npm. The counts below were measured from the public root barrel and direct public `exports/*.ts` files. Repeated names across import paths count once within a package. [H01](#source-h01), [H02](#source-h02)

| Surface | Runtime export names | Hook names | Type export names |
| --- | ---: | ---: | ---: |
| `react-aria` root and direct public subpaths | 161 | 126 | 345 |
| `react-stately` root and direct public subpaths | 69 | 47 | 170 |

The root barrels alone expose 160 and 68 runtime names. `filterDOMProps` and `useControlledState` are additional public subpath exports. Hook names include explicitly prefixed aliases such as `UNSTABLE_useFilteredListState`. A name present in a barrel is an observed export; it does not establish that every feature has a stable documentation contract.

Scoped packages remain a separate compatibility surface. The snapshot contains 53 `@react-aria/*/src/index.ts` barrels and 32 `@react-stately/*/src/index.ts` barrels. Some expose helpers that are private subpaths in the modern packages. Their exports are recorded separately rather than silently counted as additional modern APIs. The inventory includes test utilities and feature flags, but these are not component requirements. [H04](#source-h04)

### Relationship between hooks and components

React Aria hooks commonly accept props, a React Stately state object and one or more element refs. They return named property bundles for the relevant elements, together with derived interaction facts where required. For example, `useButton` returns `buttonProps` and `isPressed`; `useSlider` returns track, output, label and group bindings; a complex picker returns bindings for several coordinated parts. The exact signatures and returned interfaces belong in the API inventory. [H03](#source-h03), [H05](#source-h05)

React Stately hooks maintain the component's values, collection models and interaction state. They are still React hooks. The absence of rendered DOM does not make them directly reusable outside React. Framework independent packages such as `@internationalized/date` and `@internationalized/number` have a different boundary and can be evaluated directly for reuse. [H02](#source-h02), [H06](#source-h06)

React Aria Components adds composition through contexts, named slots, render props and element refs. These mechanisms connect parents to children without requiring consumers to pass every behaviour prop manually. Keel needs the same ownership and composition guarantees; it does not need to reproduce React Context or render props as public concepts. [H07](#source-h07)

### Interaction primitives

#### Press

`usePress` normalises pointer, keyboard and screen reader activation. Its `PressProps` include `isPressed`, `isDisabled`, `preventFocusOnPress`, `shouldCancelOnPointerExit` and `allowTextSelectionOnPress`. The return value contains `isPressed` and `pressProps`. `PressEvents` provides `onPress`, `onPressStart`, `onPressEnd`, `onPressUp` and `onPressChange`. The event carries pointer type, target, modifier keys and coordinates. [H08](#source-h08)

A press recogniser must distinguish a pointer held down from a completed activation. Moving off a target can end its active appearance without completing an action. Returning while still held can restart that appearance unless cancellation on exit is configured. Scrolling, pointer cancellation, disabled changes and element removal also affect the gesture. Keyboard and virtual clicks must not trigger duplicate activation through both the normaliser and the native click path.

**Keel disposition — implement differently.** Use a reusable press controller only where the required contract extends native activation. Keep a native button as a button. Define the controller's states, pointer identity, accepted keys, event order, cancellation rules and cleanup. Preserve native form submission and link activation deliberately.

#### Hover

`useHover` returns `isHovered` and `hoverProps`, with start, end and change callbacks and an `isDisabled` option. It filters emulated pointer behaviour associated with touch. A normalised hover fact therefore has a more specific meaning than a bare CSS `:hover` selector. [H09](#source-h09)

**Keel disposition — implement differently.** Use CSS hover for purely visual native behaviour when it satisfies the contract. Use a controller when hover opens a preview, schedules a tooltip or participates in pointer intent. A touch interaction must not leave that controller in a persistent hovered state.

#### Focus and focus visibility

`useFocus` observes focus on the target itself. `useFocusWithin` observes the target and its descendants. `useFocusVisible` exposes page level input modality; `useFocusRing` combines focus and modality for an element or a subtree. The latter returns `isFocused`, `isFocusVisible` and `focusProps`, and supports `within`, `isTextInput` and `autoFocus`. The public `setInteractionModality` function can make programmatically moved focus visible. [H10](#source-h10)

Focus location, keyboard navigation and visible focus indication are separate concerns. A selected item need not have DOM focus. A component using `aria-activedescendant` can highlight an item while the textbox retains focus. Keel must specify which focus model each composite uses and which element receives keyboard events.

**Keel disposition — implement differently.** Prefer native focus selectors for their supported semantics. Add a shared modality service only where normalised interaction behaviour requires it. Document focus ownership and restoration independently of selection.

#### Keyboard and shortcuts

The source `KeyboardProps` interface contains `isDisabled`, `shortcuts`, `allowRepeats` and `allowComposing`, in addition to inherited `onKeyDown` and `onKeyUp`. `useKeyboard` returns `keyboardProps`. Shortcut repeat and composition handling default to false. Bindings support modifier strings including the platform dependent `Mod` modifier. [H11](#source-h11)

The current generated `useKeyboard` documentation incorrectly expands `KeyboardProps` as the HTML props of the rendered `Keyboard` component. The hook source is the authority for this audit. This is a documentation discrepancy, not a Keel requirement to reproduce those props.

**Keel disposition — implement differently.** Define event propagation, native default handling, shortcut matching, repeat behaviour and IME composition policy. Custom keyboard behaviour must not intercept normal text editing unintentionally. A keydown listener is an adapter; the component machine decides whether the command is legal.

#### Long press context menu and movement

`useLongPress` supports mouse or touch filtering, a threshold, an accessibility description and start, end and completed long press events. Its default threshold is 500 milliseconds. `useContextMenu` normalises context menu activation and reports target-relative coordinates. `useMove` emits start, move and end observations for pointer and keyboard movement. [H12](#source-h12)

**Keel disposition — implement differently.** Long press owns a timer and must invalidate it on cancellation or disposal. Context menu activation needs a keyboard route as well as pointer positioning. Movement is a gesture capability; the slider, resize handle or other component owns the resulting value. Do not use movement as a synonym for drag and drop.

### Focus and overlay infrastructure

`FocusScope` supports optional containment, restoration and initial focus. Its `useFocusManager` counterpart supplies next, previous, first and last focus movement within the scope. `useLandmark` adds application landmark navigation. Native landmarks remain meaningful without registering this additional navigation behaviour. [H13](#source-h13)

`useOverlay` handles dismissal, optional blur closing and outside interaction filtering. Its source maintains the visible overlay order so one dismissal closes the topmost eligible overlay. `useModalOverlay` additionally coordinates modal semantics, outside accessibility hiding and scroll prevention. `usePopover` combines dismissal with anchor positioning and supports the non-modal pattern required by components such as ComboBox. [H14](#source-h14)

`useOverlayPosition` exposes overlay and arrow props, resolved placement, a trigger anchor point and `updatePosition`. Inputs include placement, main and cross offsets, container padding, flipping, boundary and target refs, maximum height, arrow dimensions and an optional `getTargetRect`. Positioning a popup at a caret or context-menu point is distinct from positioning it around an entire trigger element. [H15](#source-h15)

**Keel disposition — implement differently.** Overlay ownership needs a shared stack and scoped resources. Opening registers the overlay, acquires applicable scroll and focus restrictions, observes positioning inputs and captures a restoration target. Closing releases resources in the specified order. Reopening during an exit animation must invalidate the old completion. Nested overlays must not release a restriction still required by another owner.

Open state and visual presence are separate. A closing overlay may remain rendered to animate. This does not automatically make it interactive or keep its contents in the accessibility tree. The component contract must state when focus containment, accessibility hiding and pointer interaction begin and end.

`UNSAFE_PortalProvider` and `useUNSAFE_PortalContext` are explicitly unsafe exports. They change the portal destination. React Aria documents that arbitrary destinations can affect styling and accessibility. Keel should retain a controlled overlay placement contract and define whether an implementation uses the browser top layer, a dedicated root or another container. It must not claim full equivalence among those approaches. [H16](#source-h16)

### Collections and selection

A collection model gives items stable keys, ordering, parent relationships, textual values and navigation information. Selection is a separate model built over those keys. Filtering, virtualisation or a temporary lack of rendered elements must not silently change an item's identity. [H17](#source-h17)

The React Aria family includes collection, item, section and selection checkbox hooks for listboxes, grid lists, menus, trees, tables, tabs and tags. React Stately supplies collection state, selected keys, expanded keys and selection managers where applicable. Some collections support single selection, others multiple selection, and some also permit an `all` selection sentinel. These are per-component contracts. Do not assume every component accepts every selection type. [H01](#source-h01), [H02](#source-h02), [H18](#source-h18)

The scoped compatibility surface exposes additional composition helpers including `useSelectableCollection`, `useSelectableItem`, `useSelectableList`, `useTypeSelect`, `SelectionManager`, `GridKeyboardDelegate` and `DOMLayoutDelegate`. These explain how larger components share navigation and selection behaviour. They are useful evidence for a Keel capability catalogue even when the modern package treats the corresponding subpaths as private. [H04](#source-h04)

**Keel disposition — implement differently.** Separate collection data, selection policy, keyboard navigation and rendered item registration. Preserve item actions independently of selection. A disabled item may be excluded from all interaction or only from selection, depending on the component's policy. Do not convert one of these rules into a universal disabled behaviour.

A collection acceptance contract must cover item insertion and removal while focused, retained selection while filtering, unavailable selected values, duplicate keys, section boundaries, collapsed descendants, links inside items and interactive descendants. A virtualised item must retain a stable semantic identity when its DOM node is recycled.

### Data controllers

`useListData` owns immutable list items, selected keys and filter text. Its operations include lookup; insert, insert-before and insert-after; append and prepend; remove and remove-selected; move, move-before and move-after; update; selection changes; and filter changes. `useTreeData` provides corresponding operations over parented nodes and returns root nodes, each carrying its key, parent key, value and children. [H19](#source-h19), [H20](#source-h20)

`useAsyncList` extends the list data model with `load`, optional `sort`, pagination cursors, an abort signal, loading state, error state, reload and load-more. The source distinguishes `idle`, `loading`, `loadingMore`, `sorting`, `filtering` and `error`. These are the source controller's internal states. They do not replace Keel's public activity vocabulary. [H21](#source-h21)

**Keel disposition — implement differently.** Data loading needs an explicit owner with request identity. Changing a query, filter or sort order invalidates earlier results. A load-more failure can coexist with usable items from earlier pages. A successful empty result is different from an initial unloaded list. A user cancellation is different from a load error. Keep those facts available even when the public DOM projects them into fewer styling categories.

The loader owns transport activity; the collection owns navigation and selection. If the host already supplies an authoritative loader, the component consumes its snapshots and events. It must not maintain a competing request lifecycle.

### Drag and drop and clipboard

The public hooks cover standalone drag and drop, draggable and droppable collections, item bindings, drop indicators and clipboard interactions. Source types distinguish root and item targets; before, on and after positions; text, file and directory items; and allowed drop operations. The hooks expose behaviour for pointer, touch, keyboard and screen reader interaction. [H22](#source-h22)

`useClipboard` accepts a `getItems` callback for copy or cut, completion callbacks, a paste callback and a disabled option. It returns `clipboardProps`. Clipboard data uses the drag/drop item model, making transfer format support a reusable capability. [H23](#source-h23)

**Keel disposition — implement differently.** Keep payload production, target eligibility, target navigation, allowed operation, visual indication and data mutation separate. A completed drop interaction is not proof that a remote mutation succeeded. Use explicit events to hand off from the gesture owner to application work. A move must not delete the source before the destination operation is accepted under the chosen contract.

Accessible drag and drop is an independent acceptance requirement. Implementing HTML `draggable` and pointer handlers alone does not establish parity with the audited behaviour.

### Internationalisation and pure data utilities

The public internationalisation hooks expose locale and direction, collation, filtering, date formatting, number formatting, list formatting and localised messages. The date package supplies explicit types for a calendar date, local date-time, time of day and zoned date-time. The number package supplies locale-aware parsing and formatting. [H06](#source-h06), [H24](#source-h24)

**Keel disposition — implement or implement differently.** Retain these capabilities in the catalogue without forcing them into DOM elements. Locale resolution and message lookup are services; parsing, formatting, comparison and calendar arithmetic are pure utilities. Components consume their results through an explicit locale and calendar contract.

A field's formatted string is not its domain value. Number entry can temporarily contain text that is incomplete but still editable. A date without a time zone must not silently become a UTC timestamp. Direction affects keyboard and geometry rules where specified; text direction alone does not define the application's selected calendar or number system.

### Forms and validation

`useLabel` coordinates an element with its visible or ARIA label. `useField` adds description and error-message relationships. The scoped compatibility packages expose form-validation state and DOM integration helpers. Field value, validity, displayed validation result and submission outcome are different concerns. [H25](#source-h25)

**Keel disposition — implement differently.** A field should state its form owner, serialised value, reset behaviour, required and read-only semantics, native or ARIA validation mode, and error relationship. If a custom element owns form participation, implement the chosen form contract explicitly. A visible wrapper and an internal native input must not both submit the same value unintentionally.

An invalid value does not imply an application error. A failed save can leave a field valid. Pending asynchronous validation is work whose result belongs to a particular input revision. Stale validation must not overwrite the result for a later edit.

### SSR IDs props and React adapters

`SSRProvider` exists for React 16 and 17. React Aria documents that React 18 and newer use React's ID mechanism instead. `useIsSSR` reports server rendering and initial hydration. `useId`, `useObjectRef`, `mergeRefs`, `mergeProps`, `chain` and `filterDOMProps` support React and DOM integration. These are source APIs, not reasons to copy the same names into Keel. [H26](#source-h26), [H27](#source-h27)

**Keel disposition — implement differently.** Define stable IDs for label, description, control, panel and active-descendant relationships across server output and client enhancement. The initial HTML must remain meaningful before upgrade. Connection, disconnection and reconnection must attach and release owned listeners without duplicating them.

`mergeProps` combines event handlers and coordinates other props. A Keel DOM binder needs an explicit precedence policy too: which attributes belong to the host, which are controller projections, how event handlers compose, and what happens when a host changes an input during an interaction. Do not treat a generic object spread as an ownership model.

`RouterProvider` remains a public React Aria export. Current component guidance also supports rendering a router link through the `render` prop. Keel's base link contract should use a real anchor with an `href`; an application router can add interception while preserving ordinary modifier, target and download behaviour. The application owns its navigation policy. [H28](#source-h28)

### Acceptance requirements for shared capabilities

The following cases belong in the eventual Keel conformance suite. They were identified by source and documentation review; this audit has not executed browser, keyboard or assistive technology tests against a Keel implementation.

| Capability | Observable acceptance case |
| --- | --- |
| Activation | Pointer, touch, keyboard and virtual activation cause one action and preserve native defaults where applicable. |
| Gesture cancellation | Leaving, scrolling, cancelling a pointer, disabling or disconnecting ends the correct gesture without a late action. |
| Focus | Opening, closing, nested overlays and trigger removal have a defined focus destination. |
| Keyboard | Orientation, direction, text editing, modifier keys, IME composition and repeated keys follow the component contract. |
| Selection | Focus, highlight, selection, item actions and disabled policies remain independently correct. |
| Async data | A late response for an older query cannot replace current results; an append failure retains existing usable data. |
| Validation | An older validation result cannot mark a newer value valid or invalid. |
| Presence | A stale exit completion cannot remove a reopened overlay or release its current resources. |
| Forms | Submit, reset, autofill, required, disabled and read-only behaviour matches the chosen element contract. |
| Internationalisation | Formatting, parsing, direction, keyboard movement and calendar arithmetic agree for the chosen locale. |
| Virtualisation | Logical ordering, focus and semantic IDs survive offscreen items and DOM recycling. |
| Drag and drop | Keyboard and screen reader users can discover targets, choose an allowed operation, cancel and complete it. |
| Lifecycle | Repeated connection and disconnection leave one set of owned resources and no stale callbacks. |
| Styling | Public facts remain consistent with semantic attributes and can be styled without reading private machine state. |

### Scope and evidence limits

The source inventory records exported names, signatures, declared types and return fields. The behaviour chapters interpret those contracts and identify implementation requirements. Neither proves runtime correctness in every browser. Existing upstream tests are useful evidence and test-design input; their presence is not evidence that a new Keel implementation passes them.

Current markdown documentation contains incomplete generated sections, including unexpanded function API blocks and empty option/interface sections on several hook pages. The `useKeyboard` name collision is a concrete example. Source declarations were therefore used to recover the contractual API. Keep such discrepancies in the audit record so future updates can distinguish a source change from a documentation repair.

The cross-library union remains a later catalogue operation. Add a capability when another source identifies behaviour missing from this baseline. Record its source, interaction guarantees, conflicts and disposition. Do not union incompatible property names, defaults or event orders into one Keel API. Use the agreed dispositions: implement, implement differently, proposed deviation, deferred and unresolved.


## Supporting parts and source availability

### Parts outside the family navigation

The documentation navigation lists 55 component families. The public package contains more names because it also exports their parts, contexts, layout classes, integration utilities and types. Counting all exported functions as components would overstate the component inventory.

`Label`, `Text`, `Heading`, `Header`, `Keyboard`, `Input`, `TextArea`, `Group` and `FieldError` provide shared composition boundaries. Their exact HTML attributes, render contracts and refs are in the API catalogue. Keel should retain semantic native markup for their simple forms. A heading level, keyboard shortcut description or field label does not require a lifecycle owner merely because RAC exports a React component for it. A Group's focus or hover observation can require a shared binding when that observation is part of the required contract. [RAC exports](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/exports/index.ts).

`Collection`, `Section`, `CollectionBuilder`, `createLeafComponent` and `createBranchComponent` support RAC's collection construction and rendering model. A corresponding Keel collection model needs stable keys, parentage, text values and item registration. It does not need to reproduce the React construction mechanism. Renderer extension points require a documented boundary because a virtualised renderer can create and recycle nodes while an ordinary controller preserves host-owned structure.

`SharedElementTransition` provides a scope for named `SharedElement` instances that animate between parents. SharedElement takes `name`, optional `isVisible`, and render/style inputs; its render state exposes entering and exiting. `SelectionIndicator` uses that infrastructure to represent selection movement and accepts `isSelected`. These are presentation lifecycles. They do not own selected keys or justify delaying the committed selection until an animation finishes. Keel can retain a CSS-first indicator for the basic case and add a small presence/measurement machine for animation across elements. [Shared element source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/SharedElementTransition.tsx), [Selection indicator source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/SelectionIndicator.tsx).

Provider and context exports describe composition and ownership. Ref helpers, prop merging and renderer hooks describe framework integration. Keep those entries in the source inventory so that nothing disappears during the audit. Give them a Keel capability disposition before deciding whether a public counterpart is needed.

### Availability and compatibility

| Source surface | Evidence | Consequence for the Keel baseline |
| --- | --- | --- |
| Compact Checkbox, Radio and Switch | Explicit source deprecation in favour of Field and Button parts | Record the old surface for migration; use the separated responsibilities when designing new composition |
| Select and ComboBox legacy selected-key callbacks | Source retains deprecated `selectedKey`, `defaultSelectedKey` and `onSelectionChange` | Preserve traceability; prefer the current value/selection-mode contract for new requirements |
| Toast components and queue | Public RAC exports use `UNSTABLE_` prefixes | Capability can be adopted; do not promise stable upstream API compatibility |
| TokenField | Introduced as alpha in release 1.20.0; later value API changes are documented | Treat its editor contract as subject to revision; no stable promotion is established by this audit |
| Tree sections | Current documentation marks section support as alpha | Separate the feature's maturity from the whole Tree family |
| Unprefixed public names | Exported at the pinned revision | Public availability alone is not a blanket stability guarantee |
| Scoped compatibility packages | Some helpers remain public there while modern package paths are private | Record those compatibility exports separately; do not recommend importing modern private paths |

Sources: [Checkbox source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Checkbox.tsx), [Radio source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/RadioGroup.tsx), [Switch source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Switch.tsx), [release 1.20.0](https://react-aria.adobe.com/releases/v1-20-0), [release 1.21.0](https://react-aria.adobe.com/releases/v1-21-0), [Tree documentation](https://react-aria.adobe.com/Tree).

## Keel capability catalogue

### Required capability groups

This is the first capability catalogue derived from React Aria. It is deliberately separate from the source symbol inventory. The identifiers are proposed stable requirement keys for subsequent implementation work. They are not proposed JavaScript function names.

| ID | Capability | Representative consumers | Proposed Keel form |
| --- | --- | --- | --- |
| K01 | Native activation and form semantics | Button, Link, native inputs | Native element contract |
| K02 | Normalised press and cancellation | Button, toggle, collection actions | Shared interaction controller |
| K03 | Hover intent and departure grace | Tooltip, submenu, PreviewTrigger | Controller with owned timers |
| K04 | Focus observation and modality | Interactive controls | Document service and element binding |
| K05 | Roving focus and active descendants | Radio groups, tabs, menus, comboboxes | Navigation controller with explicit strategy |
| K06 | Keyboard shortcuts and composition policy | Menus, editors, toolbar | Keyboard binding and controller events |
| K07 | Controlled and uncontrolled value channels | All editable controls | Owner contract and adapter protocol |
| K08 | Stable collection identity and ordering | Lists, trees, tables, tags | Collection model and registration |
| K09 | Single multiple and range selection | Lists, calendars, sliders | Selection policies under a controller |
| K10 | Expansion and navigation state | Tree, NavigationTree, disclosure | Expansion or route owner |
| K11 | Text buffer and commit policy | Number, date, time and colour fields | Editing controller and parser |
| K12 | Field naming descriptions and validation | Forms and fields | Semantic binding and validation owner |
| K13 | Form submission reset and restoration | Form controls and custom elements | Native or form associated adapter |
| K14 | Popup visibility dismissal and stacking | Menu, dialog, popover, picker | Browser binding and shared overlay service |
| K15 | Positioning and viewport observation | Popup families | Geometry utility and resource owner |
| K16 | Focus containment entry and restoration | Modal surfaces and nested overlays | Native modality or shared focus service |
| K17 | Live announcements | Async collections, progress, DnD, toast | Scoped announcement service |
| K18 | Async data loading and pagination | Collection consumers | Host loader or explicit data controller |
| K19 | Locale formatting and parsing | Number, date, time and colour controls | Pure libraries and locale service |
| K20 | Date calendars and time zones | Date and calendar families | Explicit value model and utilities |
| K21 | Pointer movement and bounded adjustment | Slider, colour area, resizer, sheet | Gesture controller and geometry |
| K22 | Drag and drop with keyboard parity | Collections and DropZone | Session controller and transfer model |
| K23 | File and clipboard transfer | FileTrigger, DropZone, TokenField | Native input binding and transfer adapter |
| K24 | Presence and shared element animation | Modal, tabs, selection indicators | Presence controller with stale completion guards |
| K25 | Queue admission and notification timing | Toast | Queue owner and per-item lifecycle |
| K26 | Virtual layout and item recycling | Virtualised lists and tables | Specialist renderer |
| K27 | Mixed text and token editing | TokenField | Editor model, selection and renderer |
| K28 | DOM upgrade cleanup and reconnection | Every scripted family | Canonical attachment lifecycle |
| K29 | Public state projection | Every applicable family | Read only DOM projection contract |
| K30 | Framework integration | React and future adapters | Thin lifecycle and rendering adapter |

Reuse capability requirements across families. A family specification adds the constraints that differ: a menu action is not listbox selection, a combobox's input owns text editing keys, and a date range has constraints absent from ordinary multiple selection.

### Extending the catalogue with other libraries

A later cross-library audit should form a union of capabilities and guarantees. Do not form a union of prop names. Two libraries can use the same name for different semantics or different names for the same capability.

For every added source, record its exact version, source symbol, behaviour, defaults, supported modes and evidence. Map it to an existing capability or create a new capability with a concrete reason. Record conflicts as decisions: focus wrapping versus stopping, selection following focus versus manual activation, dismissal defaults, controlled ownership and form serialisation are behavioural differences.

Keep the source record unchanged when choosing Keel's rule. A proposed deviation must name the source behaviour, Keel's behaviour, the reason and the affected acceptance cases. This allows a later audit to distinguish an intentional decision from a missing feature.

## Gaps and implementation decisions

### Differences from current Keel

The following comparison uses the pinned Keel contract documentation. It records documented capability gaps. It does not claim that uninspected application code lacks a workaround.

| Area | Current Keel contract | React Aria baseline and proposed disposition |
| --- | --- | --- |
| Ordinary controls | Native form controls and CSS primitives | Implement differently; keep the native path and add only required extra capabilities |
| Menu | Plain actions, no links, checks, nested menus or interactive descendants | Implement richer menu composition, selection groups, submenus and context triggers through explicit contracts |
| Combobox | Single selection, supplied plain options, host filtering, no groups or virtualisation | Implement current value models, multiple selection, rich options, sections and composable data loading where adopted |
| Tabs | Manual activation by default; mounted panels | Keep manual default as a proposed deviation; expose automatic activation explicitly and decide panel presence separately |
| Tree | Controlled expansion and one selected item | Add multi selection, collection/DnD capabilities separately; keep route navigation as a distinct NavigationTree contract |
| Dialog and drawer | Native dialog, browser owned visibility, no swipe gestures | Implement differently; retain native modality and add a separately specified Sheet capability |
| Tooltip | Text-only surface with owned delays | Preserve; add PreviewTrigger for interactive preview content instead of putting controls in tooltips |
| Tables and grids | Static/native structures plus existing application conventions | Add interactive grid navigation, sorting requests, selection, column resizing and optional hierarchy |
| Date and time | Native controls cover simple cases | Add segmented editing, calendar systems, range policies and explicit time zone types when required |
| Sliders and colour controls | Simple native range supported; multithumb unavailable | Add coordinated values and pointer geometry; retain native simple cases |
| Async data | Host owns fetching for present combobox | Preserve owner boundary; introduce reusable loader capability only when it has an explicit owner |
| Drag and drop | No full parity contract established by the current documented surface | Implement keyboard and assistive technology participation as part of the capability |
| Virtualisation | Ordinary controllers do not create or move nodes | Introduce a separate renderer boundary; do not weaken ordinary controller ownership |
| Token editing | No mixed text/token editor contract established | Deferred or separately scoped specialist editor; plain tags plus input are a different capability |
| Toast | Explicit store, cap of three, pause reasons, persistent errors/actions | Preserve these deliberate policies; record differences from upstream queue defaults |
| DOM state | Current component-specific attributes plus agreed new vocabulary | Adopt a single projection contract, retaining appropriate semantic attributes |

Sources: [Keel design system overview](https://github.com/andyjessop/keel/blob/a2a17abf95178bb66005af7aff0c0b269c7555d0/packages/design-system/README.md), [Keel exact contracts](https://github.com/andyjessop/keel/blob/a2a17abf95178bb66005af7aff0c0b269c7555d0/packages/design-system/docs/contracts.md). React Aria evidence is given in the corresponding family chapters and API catalogue.

The pinned Keel README says browser contract tests are deferred until the browser provider is wired. Its contracts document says Chromium, Firefox and WebKit are covered by browser tests. These statements do not establish the same assurance boundary. Treat executed browser coverage as unresolved until the runner and results are checked. This audit has not run Keel's test suite.

### Decisions required before implementation

| Decision | Recommendation | Status |
| --- | --- | --- |
| Native versus enhanced controls | Keep both when they have distinct, documented capability contracts | Implement differently |
| Public machine shape | Small flat event machines with one owner per lifecycle | Existing requirement |
| Framework ownership | Controller is canonical; React and custom elements are adapters | Existing requirement |
| Readiness serialisation | Explicit `true` and `false` strings on enhanced roots | Proposal |
| Specialised DOM states | Add transition, dragging, drop target, resizing and calendar metadata only with precise owner definitions | Unresolved naming decisions |
| Controlled values | Preserve request/acceptance ownership; do not copy React callback timing without a DOM contract | Existing requirement with per-family specifications needed |
| Open state | Preserve native visibility authority for native overlays; design any controlled extension explicitly | Implement differently |
| Form participation | Prefer native descendants; use form associated custom elements only for a concrete need | Recommendation |
| Default tab activation | Retain Keel manual activation; expose automatic activation when suitable | Proposed deviation from RAC default |
| Key serialisation | Define property value types, DOM IDs and form values separately | Unresolved per-family contract |
| Rich renderer boundary | Introduce an explicit renderer interface for virtualisation and TokenField | Recommendation |
| Browser and assistive technology matrix | Agree supported engines, platforms and representative assistive technologies before conformance claims | Verification required |

### Suggested implementation order

First establish the machine, attachment, projection, field, focus and overlay contracts using a native action, a tooltip, a dialog and a combobox. These examples exercise native behaviour, timers, asynchronous results, focus restoration and composite navigation.

Then implement the collection model, selection policies, keyboard delegates and data loader boundary. Lists, menus, tabs, select, grid lists, tables and trees reuse these capabilities. Keeping their owners explicit avoids separate implementations of key identity and focus recovery.

Add number, date, time, multi thumb and colour controls after the value, form and gesture contracts are stable. Evaluate the existing framework independent internationalisation packages for reuse. Do not replace their value models with strings merely to simplify attributes.

Treat virtualisation, gesture sheets, accessible drag and drop and TokenField as separately scoped implementation work. Their requirements remain in the baseline. Their rendering, document or transfer boundaries justify dedicated acceptance plans.

## Verification and completion criteria

### Evidence supplied by this audit

The audit enumerates the selected modern public entrypoints and resolves every named export to its declaration. The API catalogue retains inherited members, exact generic signatures, public class methods, annotated defaults and selector tags. It separates protected extension points from ordinary public members and excludes private implementation fields. The compatibility inventory is separately labelled.

The prose reviews every family in the current component navigation and adds supporting parts that the navigation does not list independently. Source declarations resolve the identified documentation collisions. Component chapters identify observable acceptance cases and map them to the Keel architecture.

This establishes a source and contract baseline. It does not establish that every browser event order was exercised, every source branch was reviewed, or every assistive technology behaves identically. The source test files provide additional implementation evidence; they are not evidence of a test run performed for this audit.

### Required conformance dimensions

| Dimension | Required evidence |
| --- | --- |
| Semantic structure | Correct roles, native elements, accessible names, descriptions, relationships and hidden-state handling |
| Keyboard | Tab order, arrows, Home/End, Page keys, Enter/Space, Escape, modifiers, repeated keys and IME where applicable |
| Pointer and touch | Press cancellation, scrolling, pointer capture, drag boundaries, long press and mixed input |
| Focus | Entry, containment, restoration, removed targets, nested overlays and virtual focus |
| Value ownership | Controlled acceptance/refusal, uncontrolled defaults, external updates and reset |
| Form integration | Submitted data, disabled fields, validation, reset, autofill and restoration |
| Collections | Stable keys, dynamic insertion/removal, unavailable selection, sections, filtering and virtualisation |
| Async work | Cancellation, superseded requests, late results, partial failure and retained data |
| Motion | Reduced motion, interruption, missing completion events and reopening during exit |
| Internationalisation | RTL, locale parsing/formatting, number systems, calendars and time zone boundaries |
| Styling | External selectors and tokens work without private state knowledge; geometry and semantics agree |
| Lifecycle | Upgrade, partial markup, reconnect, adoption, duplicate attachment and idempotent destroy |

For stateful interactions, test both orders when two events can compete. Examples include completion before cancellation and cancellation before completion; exit completion before reopen and reopen before exit completion; host rejection before blur and blur before the accepted update. Assert the final value, DOM semantics, emitted events and released resources, not only the machine's state name.

### Requirement record for each Keel family

Every implementation specification should contain: stable requirement ID; audited source/version; chosen capability subset; disposition; canonical HTML anatomy; host/controller/browser ownership; exact public options and events; value and form serialisation; private machine states and transition table; public DOM projections; keyboard/pointer/focus rules; composition and nesting rules; resource lifetimes; SSR and upgrade behaviour; acceptance cases; and remaining evidence gaps.

An implementation is ready when each adopted capability has an explicit contract and passing evidence at the appropriate level. Native browser behaviour still needs integration checks where Keel's styling, DOM structure or adapters could change it. A source export appearing in the catalogue does not automatically become a product requirement or a custom element.



## Complete modern hook name catalogue

The following groups enumerate all 173 unique hook names in the two modern public surfaces. Names are reproduced as exported, including explicit unstable aliases. Related non-hook runtime exports are recorded in the machine-readable inventory. [H01](#source-h01), [H02](#source-h02)


### react-aria hook families

| Source family | Exported hooks |
| --- | --- |
| autocomplete | `useAutocomplete` |
| breadcrumbs | `useBreadcrumbItem`, `useBreadcrumbs` |
| button | `useButton`, `useToggleButton`, `useToggleButtonGroup`, `useToggleButtonGroupItem` |
| calendar | `useCalendar`, `useCalendarCell`, `useCalendarGrid`, `useCalendarHeading`, `useCalendarMonthPicker`, `useCalendarYearPicker`, `useRangeCalendar` |
| checkbox | `useCheckbox`, `useCheckboxGroup`, `useCheckboxGroupItem` |
| color | `useColorArea`, `useColorChannelField`, `useColorField`, `useColorSlider`, `useColorSwatch`, `useColorWheel` |
| combobox | `useComboBox` |
| datepicker | `useDateField`, `useDatePicker`, `useDateRangePicker`, `useDateSegment`, `useTimeField` |
| dialog | `useDialog` |
| disclosure | `useDisclosure` |
| dnd | `useClipboard`, `useDrag`, `useDraggableCollection`, `useDraggableItem`, `useDrop`, `useDropIndicator`, `useDroppableCollection`, `useDroppableItem` |
| focus | `useFocusManager`, `useFocusRing` |
| gridlist | `useGridList`, `useGridListItem`, `useGridListSection`, `useGridListSelectionCheckbox` |
| i18n | `useCollator`, `useDateFormatter`, `useFilter`, `useListFormatter`, `useLocale`, `useLocalizedStringDictionary`, `useLocalizedStringFormatter`, `useNumberFormatter` |
| interactions | `useContextMenu`, `useFocus`, `useFocusVisible`, `useFocusWithin`, `useFocusable`, `useHover`, `useInteractOutside`, `useKeyboard`, `useLongPress`, `useMove`, `usePress` |
| label | `useField`, `useLabel` |
| landmark | `useLandmark` |
| link | `useLink` |
| listbox | `useListBox`, `useListBoxSection`, `useOption` |
| menu | `useMenu`, `useMenuItem`, `useMenuSection`, `useMenuTrigger`, `useSubmenuTrigger` |
| meter | `useMeter` |
| numberfield | `useNumberField` |
| overlays | `useModal`, `useModalOverlay`, `useModalProvider`, `useOverlay`, `useOverlayPosition`, `useOverlayTrigger`, `usePopover`, `usePreventScroll`, `useUNSAFE_PortalContext` |
| progress | `useProgressBar` |
| radio | `useRadio`, `useRadioGroup` |
| searchfield | `useSearchField` |
| select | `useHiddenSelect`, `useSelect` |
| separator | `useSeparator` |
| slider | `useSlider`, `useSliderThumb` |
| ssr | `useIsSSR` |
| switch | `useSwitch` |
| table | `useTable`, `useTableCell`, `useTableColumnHeader`, `useTableColumnResize`, `useTableHeaderRow`, `useTableRow`, `useTableRowGroup`, `useTableSelectAllCheckbox`, `useTableSelectionCheckbox` |
| tabs | `useTab`, `useTabList`, `useTabPanel` |
| tag | `useTag`, `useTagGroup` |
| textfield | `useTextField` |
| toast | `useToast`, `useToastRegion` |
| tokenfield | `useToken`, `useTokenField` |
| toolbar | `useToolbar` |
| tooltip | `usePreviewTrigger`, `useTooltip`, `useTooltipTrigger` |
| tree | `useTree`, `useTreeItem` |
| utils | `useId`, `useObjectRef` |
| visually-hidden | `useVisuallyHidden` |


### react-stately hook families

| Source family | Exported hooks |
| --- | --- |
| calendar | `useCalendarState`, `useRangeCalendarState` |
| checkbox | `useCheckboxGroupState` |
| collections | `useCollection` |
| color | `useColorAreaState`, `useColorChannelFieldState`, `useColorFieldState`, `useColorPickerState`, `useColorSliderState`, `useColorWheelState` |
| combobox | `useComboBoxState` |
| data | `useAsyncList`, `useListData`, `useTreeData` |
| datepicker | `useDateFieldState`, `useDatePickerState`, `useDateRangePickerState`, `useTimeFieldState` |
| disclosure | `useDisclosureGroupState`, `useDisclosureState` |
| dnd | `useDraggableCollectionState`, `useDroppableCollectionState` |
| list | `UNSTABLE_useFilteredListState`, `useListState`, `useSingleSelectListState` |
| menu | `useMenuTriggerState`, `useSubmenuTriggerState` |
| numberfield | `useNumberFieldState` |
| overlays | `useOverlayTriggerState` |
| radio | `useRadioGroupState` |
| searchfield | `useSearchFieldState` |
| select | `useSelectState` |
| selection | `useMultipleSelectionState` |
| slider | `useSliderState` |
| table | `UNSTABLE_useFilteredTableState`, `useTableColumnResizeState`, `useTableState` |
| tabs | `useTabListState` |
| toast | `useToastQueue`, `useToastState` |
| toggle | `useToggleGroupState`, `useToggleState` |
| tokenfield | `useTokenFieldState` |
| tooltip | `useTooltipTriggerState` |
| tree | `useTreeState` |
| utils | `useControlledState` |
| virtualizer | `useVirtualizerState` |


## Supplementary scoped package hook catalogue

These names appear in scoped package barrels but not in the modern public runtime inventory above. Several forward to paths explicitly marked private in the modern packages. Record them as compatibility and implementation evidence; do not promote them automatically to the proposed Keel API. The two scopes add 56 and 5 hook names respectively. [H04](#source-h04)

| Scoped package | Additional hook names |
| --- | --- |
| `@react-aria/actiongroup` | `useActionGroup`, `useActionGroupItem` |
| `@react-aria/autocomplete` | `useSearchAutocomplete` |
| `@react-aria/collections` | `useCachedChildren`, `useIsHidden` |
| `@react-aria/datepicker` | `useDisplayNames` |
| `@react-aria/focus` | `useHasTabbableChild` |
| `@react-aria/form` | `useFormValidation` |
| `@react-aria/grid` | `useGrid`, `useGridCell`, `useGridRow`, `useGridRowGroup`, `useGridSelectionAnnouncement`, `useGridSelectionCheckbox`, `useHighlightSelectionDescription` |
| `@react-aria/i18n` | `useMessageFormatter` |
| `@react-aria/interactions` | `useFocusVisibleListener`, `useInteractionModality`, `useScrollWheel` |
| `@react-aria/overlays` | `useOverlayFocusContain` |
| `@react-aria/selection` | `useSelectableCollection`, `useSelectableItem`, `useSelectableList`, `useTypeSelect` |
| `@react-aria/spinbutton` | `useSpinButton` |
| `@react-aria/ssr` | `useSSRSafeId` |
| `@react-aria/steplist` | `useStepList`, `useStepListItem` |
| `@react-aria/textfield` | `useFormattedTextField` |
| `@react-aria/toggle` | `useToggle` |
| `@react-aria/utils` | `UNSTABLE_useLoadMoreSentinel`, `useDeepMemo`, `useDescription`, `useDrag1D`, `useEffectEvent`, `useEnterAnimation`, `useEvent`, `useExitAnimation`, `useFormReset`, `useGlobalListeners`, `useLabels`, `useLayoutEffect`, `useLinkProps`, `useLoadMore`, `useLoadMoreSentinel`, `useResizeObserver`, `useRouter`, `useSlotId`, `useSyncRef`, `useSyntheticLinkProps`, `useUpdateEffect`, `useUpdateLayoutEffect`, `useValueEffect`, `useViewportSize` |
| `@react-aria/virtualizer` | `useScrollView`, `useVirtualizerItem` |
| `@react-stately/autocomplete` | `useAutocompleteState` |
| `@react-stately/form` | `useFormValidationState` |
| `@react-stately/grid` | `useGridState` |
| `@react-stately/steplist` | `useStepListState` |
| `@react-stately/table` | `UNSTABLE_useTreeGridState` |


## API catalogue and extraction boundary

The HTML edition embeds the complete machine-readable catalogue and a searchable API browser. The Word edition contains the full narrative audit, family inventory, hook catalogue and source registers. It does not print thousands of inherited API members. Use the HTML catalogue for exact source signatures and per-member provenance.

| Package | Public entrypoint files | Named exports | Runtime export names | Explicit type-only names |
| --- | ---: | ---: | ---: | ---: |
| react-aria-components | 83 | 659 | 302 | 357 |
| react-aria | 96 | 506 | 161 | 345 |
| react-stately | 44 | 239 | 69 | 170 |

Names are deduplicated within a package across the root and direct public entrypoints. An alias counts as its public name. Classes can occupy both TypeScript namespaces; the type-only column counts explicit type-only exports rather than double-counting runtime classes. These are API names, not component counts.

The extraction resolves 1,404 named exports with no unresolved public symbol. It records 173 React Aria and React Stately hook names, and separately retains RAC composition hooks and re-exports. The scoped compatibility inventory adds 61 hook spellings across its two package groups; it is not silently merged into the modern import surface.

Inherited React DOM members use @types/react 19.2.2; platform declarations use TypeScript 5.9.3. The catalogue preserves generic declarations, unions and index signatures alongside flattened fields. A union field list alone contains only its common fields and must not be treated as every variant. Private class fields are excluded; protected extension points are labelled separately. Primitive return values retain their exact types without String or Array prototype noise.

The 19 unresolved localisation wildcard imports belong to the source build pipeline. No public export is unresolved. This extraction is not a clean production build or a run of the upstream test suite. The literal data-attribute scan records source mentions; actual selectors and their owning parts must be read through the render-prop declarations and behavioural chapters.

Complete means complete named export enumeration within this declared boundary. The behavioural audit is not an exhaustive proof of every runtime path or browser and assistive technology conformance.


## Source registers

Source links use the pinned Adobe commit wherever possible. Documentation pages are a retrieved current view. Numbered control and hook references resolve to the groups below; collection chapters cite their sources directly.



### Control sources

All source links below refer to the inspected commit. Documentation links were retrieved on 29 November 2026. These are source-reading and contract-analysis results; browser and assistive-technology execution has not been performed as part of this chapter.

<a id="source-c01"></a>

- **C01** [Package exports](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/exports/index.ts), [package version](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/package.json), [CheckboxGroup documentation](https://react-aria.adobe.com/CheckboxGroup), [TimeField documentation](https://react-aria.adobe.com/TimeField), [DateRangePicker documentation](https://react-aria.adobe.com/DateRangePicker), [RangeCalendar documentation](https://react-aria.adobe.com/RangeCalendar).
<a id="source-c02"></a>

- **C02** [Form source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Form.tsx), [form validation state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/form/useFormValidationState.ts), [Form documentation](https://react-aria.adobe.com/Form).
<a id="source-c03"></a>

- **C03** [Component render and slot contracts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/utils.tsx).
<a id="source-c04"></a>

- **C04** [Button source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Button.tsx), [Button documentation](https://react-aria.adobe.com/Button).
<a id="source-c05"></a>

- **C05** [Press behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/usePress.ts), [button behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/button/useButton.ts).
<a id="source-c06"></a>

- **C06** [Link source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Link.tsx), [Link documentation](https://react-aria.adobe.com/Link).
<a id="source-c07"></a>

- **C07** [ToggleButton source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ToggleButton.tsx), [ToggleButton documentation](https://react-aria.adobe.com/ToggleButton).
<a id="source-c08"></a>

- **C08** [ToggleButtonGroup source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ToggleButtonGroup.tsx), [ToggleButtonGroup documentation](https://react-aria.adobe.com/ToggleButtonGroup).
<a id="source-c09"></a>

- **C09** [Checkbox and field parts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Checkbox.tsx), [Checkbox documentation](https://react-aria.adobe.com/Checkbox).
<a id="source-c10"></a>

- **C10** [Checkbox group state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/checkbox/useCheckboxGroupState.ts), [checkbox group semantics](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/checkbox/useCheckboxGroup.ts).
<a id="source-c11"></a>

- **C11** [RadioGroup source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/RadioGroup.tsx), [radio group state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/radio/useRadioGroupState.ts), [RadioGroup documentation](https://react-aria.adobe.com/RadioGroup).
<a id="source-c12"></a>

- **C12** [Switch source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Switch.tsx), [Switch documentation](https://react-aria.adobe.com/Switch).
<a id="source-c13"></a>

- **C13** [TextField source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TextField.tsx), [Input source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Input.tsx), [TextArea source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/TextArea.tsx).
<a id="source-c14"></a>

- **C14** [SearchField source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/SearchField.tsx), [search keyboard and clear behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/searchfield/useSearchField.ts).
<a id="source-c15"></a>

- **C15** [NumberField source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/NumberField.tsx), [number field state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/numberfield/useNumberFieldState.ts), [number field behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/numberfield/useNumberField.ts).
<a id="source-c16"></a>

- **C16** [Slider source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Slider.tsx), [slider state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/slider/useSliderState.ts), [Slider documentation](https://react-aria.adobe.com/Slider).
<a id="source-c17"></a>

- **C17** [FieldError source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/FieldError.tsx), [Label source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Label.tsx), [Text source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Text.tsx).
<a id="source-c18"></a>

- **C18** [Group source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Group.tsx).
<a id="source-c19"></a>

- **C19** [Date and time value types](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/datepicker/types.ts).
<a id="source-c20"></a>

- **C20** [DateField and TimeField source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DateField.tsx), [date segment behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/datepicker/useDateSegment.ts).
<a id="source-c21"></a>

- **C21** [DatePicker source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/DatePicker.tsx), [DatePicker state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/datepicker/useDatePickerState.ts).
<a id="source-c22"></a>

- **C22** [DateRangePicker behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/datepicker/useDateRangePicker.ts), [DateRangePicker state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/datepicker/useDateRangePickerState.ts).
<a id="source-c23"></a>

- **C23** [Calendar state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/calendar/useCalendarState.ts), [calendar types](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/calendar/types.ts).
<a id="source-c24"></a>

- **C24** [Calendar parts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/Calendar.tsx), [calendar month picker](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarMonthPicker.ts), [calendar year picker](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useCalendarYearPicker.ts).
<a id="source-c25"></a>

- **C25** [RangeCalendar state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/calendar/useRangeCalendarState.ts).
<a id="source-c26"></a>

- **C26** [RangeCalendar interaction policies](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/calendar/useRangeCalendar.ts).
<a id="source-c27"></a>

- **C27** [Colour value interface](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/types.ts), [colour parsing and conversion](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/Color.ts).
<a id="source-c28"></a>

- **C28** [ColorThumb source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorThumb.tsx).
<a id="source-c29"></a>

- **C29** [ColorArea source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorArea.tsx), [colour area behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/color/useColorArea.ts).
<a id="source-c30"></a>

- **C30** [ColorSlider source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorSlider.tsx), [colour slider behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/color/useColorSlider.ts).
<a id="source-c31"></a>

- **C31** [ColorWheel source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorWheel.tsx), [colour wheel behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/color/useColorWheel.ts).
<a id="source-c32"></a>

- **C32** [ColorField source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorField.tsx), [colour field state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/useColorFieldState.ts).
<a id="source-c33"></a>

- **C33** [ColorSwatch source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorSwatch.tsx), [colour swatch behaviour](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/color/useColorSwatch.ts).
<a id="source-c34"></a>

- **C34** [ColorSwatchPicker source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorSwatchPicker.tsx).
<a id="source-c35"></a>

- **C35** [ColorPicker source](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/ColorPicker.tsx), [colour picker state](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/color/useColorPickerState.ts).
<a id="source-c36"></a>

- **C36** [React Aria exports](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/exports/index.ts), [React Stately exports](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/exports/index.ts).


### Hook sources

<a id="source-h01"></a>

#### H01 React Aria public exports and package manifest

- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/exports/index.ts)
- [package.json](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/package.json)
- [filterDOMProps.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/exports/filterDOMProps.ts)

<a id="source-h02"></a>

#### H02 React Stately public exports and package manifest

- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/exports/index.ts)
- [package.json](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/package.json)
- [useControlledState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/exports/useControlledState.ts)

<a id="source-h03"></a>

#### H03 Hooks guide

- [hooks](https://react-aria.adobe.com/hooks)

<a id="source-h04"></a>

#### H04 Scoped compatibility exports

- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-aria/selection/src/index.ts)
- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-aria/grid/src/index.ts)
- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-aria/utils/src/index.ts)
- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-aria/virtualizer/src/index.ts)
- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-stately/selection/src/index.ts)
- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-stately/form/src/index.ts)

<a id="source-h05"></a>

#### H05 Representative hook return contracts

- [useButton.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/button/useButton.ts)
- [useSlider.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/slider/useSlider.ts)
- [useDateRangePicker.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/datepicker/useDateRangePicker.ts)

<a id="source-h06"></a>

#### H06 Internationalized packages

- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@internationalized/date/src/index.ts)
- [index.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@internationalized/number/src/index.ts)
- [date](https://react-aria.adobe.com/internationalized/date)
- [number](https://react-aria.adobe.com/internationalized/number)

<a id="source-h07"></a>

#### H07 Composition and customisation

- [customization](https://react-aria.adobe.com/customization)
- [utils.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria-components/src/utils.tsx)

<a id="source-h08"></a>

#### H08 Press contract

- [usePress.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/usePress.ts)
- [events.d.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-types/shared/src/events.d.ts)
- [usePress](https://react-aria.adobe.com/usePress)

<a id="source-h09"></a>

#### H09 Hover contract

- [useHover.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useHover.ts)
- [useHover](https://react-aria.adobe.com/useHover)

<a id="source-h10"></a>

#### H10 Focus observation and visibility

- [useFocus.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useFocus.ts)
- [useFocusWithin.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useFocusWithin.ts)
- [useFocusVisible.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useFocusVisible.ts)
- [useFocusRing.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/focus/useFocusRing.ts)
- [useFocusVisible](https://react-aria.adobe.com/useFocusVisible)

<a id="source-h11"></a>

#### H11 Keyboard and shortcuts

- [useKeyboard.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useKeyboard.ts)
- [createKeyboardShortcutHandler.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/createKeyboardShortcutHandler.ts)
- [useKeyboard](https://react-aria.adobe.com/useKeyboard)

<a id="source-h12"></a>

#### H12 Long press context menu and move

- [useLongPress.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useLongPress.ts)
- [useContextMenu.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useContextMenu.ts)
- [useMove.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/interactions/useMove.ts)

<a id="source-h13"></a>

#### H13 Focus scopes and landmarks

- [FocusScope.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/focus/FocusScope.tsx)
- [useLandmark.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/landmark/useLandmark.ts)
- [FocusScope](https://react-aria.adobe.com/FocusScope)

<a id="source-h14"></a>

#### H14 Overlay ownership and dismissal

- [useOverlay.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/useOverlay.ts)
- [useModalOverlay.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/useModalOverlay.ts)
- [usePopover.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/usePopover.ts)

<a id="source-h15"></a>

#### H15 Overlay geometry

- [useOverlayPosition.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/useOverlayPosition.ts)

<a id="source-h16"></a>

#### H16 Portal provider

- [PortalProvider.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/overlays/PortalProvider.tsx)
- [PortalProvider](https://react-aria.adobe.com/PortalProvider)

<a id="source-h17"></a>

#### H17 Collection model

- [collections.d.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-types/shared/src/collections.d.ts)
- [collections](https://react-aria.adobe.com/collections)

<a id="source-h18"></a>

#### H18 Selection model

- [types.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/selection/types.ts)
- [SelectionManager.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/selection/SelectionManager.ts)
- [selection](https://react-aria.adobe.com/selection)

<a id="source-h19"></a>

#### H19 List data

- [useListData.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/data/useListData.ts)
- [useListData](https://react-aria.adobe.com/useListData)

<a id="source-h20"></a>

#### H20 Tree data

- [useTreeData.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/data/useTreeData.ts)
- [useTreeData](https://react-aria.adobe.com/useTreeData)

<a id="source-h21"></a>

#### H21 Async list data

- [useAsyncList.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/data/useAsyncList.ts)
- [collections.d.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-types/shared/src/collections.d.ts)
- [useAsyncList](https://react-aria.adobe.com/useAsyncList)

<a id="source-h22"></a>

#### H22 Drag and drop

- [useDrag.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/dnd/useDrag.ts)
- [useDrop.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/dnd/useDrop.ts)
- [dnd.d.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/@react-types/shared/src/dnd.d.ts)
- [dnd](https://react-aria.adobe.com/dnd)

<a id="source-h23"></a>

#### H23 Clipboard

- [useClipboard.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/dnd/useClipboard.ts)
- [useClipboard](https://react-aria.adobe.com/useClipboard)

<a id="source-h24"></a>

#### H24 Locale and formatting

- [I18nProvider.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/i18n/I18nProvider.tsx)
- [useFilter.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/i18n/useFilter.ts)
- [useCollator.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/i18n/useCollator.ts)
- [useNumberFormatter.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/i18n/useNumberFormatter.ts)
- [useDateFormatter.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/i18n/useDateFormatter.ts)

<a id="source-h25"></a>

#### H25 Labels and validation

- [useField.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/label/useField.ts)
- [useLabel.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/label/useLabel.ts)
- [useFormValidationState.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-stately/src/form/useFormValidationState.ts)
- [useFormValidation.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/form/useFormValidation.ts)
- [forms](https://react-aria.adobe.com/forms)

<a id="source-h26"></a>

#### H26 SSR and identifiers

- [SSRProvider.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/ssr/SSRProvider.tsx)
- [useId.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/useId.ts)
- [SSRProvider](https://react-aria.adobe.com/SSRProvider)
- [useIsSSR](https://react-aria.adobe.com/useIsSSR)

<a id="source-h27"></a>

#### H27 Props and refs

- [mergeProps.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/mergeProps.ts)
- [mergeRefs.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/mergeRefs.ts)
- [useObjectRef.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/useObjectRef.ts)
- [filterDOMProps.ts](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/filterDOMProps.ts)

<a id="source-h28"></a>

#### H28 Routing integration

- [openLink.tsx](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/openLink.tsx)
- [Link](https://react-aria.adobe.com/Link)
- [customization](https://react-aria.adobe.com/customization)
