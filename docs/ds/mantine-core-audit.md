# Keel and Mantine Core component audit

**1 December 2026 · Keel workspace package 0.1.0 · Mantine Core 9.8.3**

Keel covers **61 of the 123 Mantine Core families directly**. Another **19 have partial coverage**, and **43 lack a packaged equivalent**. The first audit counted 47 direct, 23 partial and 53 missing. The live catalogue now has 90 entries. The latest catalogue pages cover checkable filter chips, literal search highlighting and file selection. Table and Grid gained report styling and responsive spans. The existing Combobox also offers a select-only mode behind the public Select component. NativeSelect exposes the browser picker.

The inventory counts documented families once, including their compound controls. The baseline is the published 9.8.3 package. Dates, charts, hooks, form management and the notifications service are separate packages. Core’s single Notification is included. [Mantine Core catalogue](https://mantine.dev/core/package/) · [Published package](https://www.npmjs.com/package/@mantine/core/v/9.8.3) · [Keel component and styling contract](../../packages/ds/README.md)

## Corrections to the three reproduced behaviours

| Original finding | Current behaviour | Regression check |
| --- | --- | --- |
| A parent changed an idle Combobox from Apple to Banana, but the input still showed Apple while the form submitted Banana’s ID. | The selection machine reconciles the idle label when the parent replaces or clears the value. It preserves an active draft and restores the current committed label on blur. A rejected selection or clear leaves the owner’s value authoritative. | Change the parent value while idle and again while editing. Assert both the input text and native FormData, then reject a clear and a selection. [Browser component tests](../../packages/ds/src/react/selection-states.spec.tsx) |
| TextField discarded external invalid state and description IDs. | TextField merges and deduplicates external help, hint and error IDs. It retains external invalid state when there is no internal error. | Supply external and generated IDs, add an internal error and clear it. Inspect the actual input attributes after each transition. [Field implementation](../../packages/ds/src/presentation/text-field.tsx) |
| An empty DataTable displayed “Page 1 of 1”. | DataTable displays a default message or caller-supplied empty content and hides the pager. Loading and failure have separate presentations. | Filter a populated table to zero rows, clear filters and sort the restored data. [Catalogue workflow tests](../../apps/ds-catalogue/tests/component-states.spec.ts) |

## What the default styles actually look like

I rendered the real packages in separate Chromium frames with their default styles. Both used the same desktop viewport scale and a 16px root font. The samples use Keel’s default theme and comfortable density. Both pending buttons receive their public loading prop and retain the original label. Both badge samples include filled, light and dot variants.

![Keel and Mantine buttons, validation fields and status badges rendered side by side](mantine-core-states.png)

| Measured sample | Keel | Mantine 9.8.3 | Interpretation |
| --- | --- | --- | --- |
| Default button and error input | Both 36px high, 14px type, 8px radius | Same three measurements | The base control size is already aligned in both colour schemes. |
| Disabled button | Light text/background `#adb5bd / #e9ecef`, dark `#696969 / #2e2e2e` | Same values | Reproducing Mantine’s disabled palette would add no coverage for this sample. |
| Filled accent button and badge | `#1971c2` background in light and dark | `#228be6` in light, `#1971c2` in dark | Keel deliberately uses higher-contrast shades. Keep the distinction between a theme choice and a missing variant. |
| Badge | 20px high, 11px type, pill radius | Same measurements | Keel now supplies pale and dot treatments as well as the filled default. |
| Invalid field | Normal input text colour, error border and message | Error-coloured input text as well as border and message | Both communicate the error when their own error prop is used. The external ARIA case is covered by the regression check above. |

These measurements cover the four named specimens. Keel’s coarse-pointer targets, density choices, scoped palettes, Macchiato theme, reduced-motion and forced-colour rules are deliberate parts of its design. Retain them when extending a component. [Keel tokens and user preferences](../../packages/ds/src/css/theme.css) · [Keel control styles](../../packages/ds/src/css/controls.css) · [Mantine Button](https://mantine.dev/core/button/) · [Mantine Input](https://mantine.dev/core/input/) · [Mantine Badge](https://mantine.dev/core/badge/)

## State and styling gaps that recur across components

Keel’s interaction state lives in reducers. For example, a save request moves the form from editing to saving. While saving, the reducer ignores another submit. A failed response makes the field error visible and allows another attempt. The button reads that same state for its busy indicator and disabled behaviour. In a controlled picker the parent owns the committed value, while the component’s reducer handles the search text and keyboard navigation. Native controls still use the browser for pressed, focused and invalid states. [Catalogue form examples](../../apps/ds-catalogue/src/state-examples.tsx) · [Component state and event inventory](component-audit.md)

| Area | Delivered | Boundary that still matters |
| --- | --- | --- |
| Waiting for an action | Button and IconButton expose native disabled and ARIA busy state with a CSS spinner, stable content size and a reduced-motion treatment. ConfirmDialog and CopyButton reuse it. A catalogue form rejects a reserved name and accepts a retry. | The caller owns the operation and its submission guard. The example uses a delayed local response. |
| Field feedback | Field/TextField support required marks and linked hint, error and success text. Input, TextField, Textarea and NativeSelect have leading/trailing content, loading, filled and unstyled variants. Explicit and native invalid states style text and choice controls. | Native HTML decides when a field becomes user-invalid. The caller supplies validation messages and determines whether the value is valid. |
| Choosing values | Searchable single selection opens on click, filters and clears. Options can be grouped. MultiSelect shares the picker and adds a labelled pill group, keyboard removal, repeated form values, reset and read-only behaviour. | The committed membership and search query have separate owners. TagsInput accepts free text. Reordering and maximum counts remain separate features. |
| Styling a single instance | Small, medium and large controls coexist in one density scope. Text fields and buttons also have radius presets. Tabs and Rating accept root class/style. Badge adds light and dot treatments. Public selectors and tokens are documented. | CSS variables remain the mechanism for custom sizes and part styling. [Supported hooks](../../packages/ds/README.md#control-states-and-styling-hooks) |
| Feedback and recovery | Skeleton keeps real children mounted and inert while hidden. DataTable distinguishes ready, pending, failure and empty results. Combobox separates a failed lookup from an empty search and supports retry plus custom busy/empty text. | The host supplies asynchronous data, retry side effects and any application-specific recovery action. |
| Overlays and focus | Popover, Menu, Combobox and Tooltip support controlled visibility. Drawer has four edges. FloatingDialog permits background interaction. HoverCard supports interactive children and touch. Menu accepts grouped actions and leading/trailing content. | Native modal dialogs still own modal focus containment. Nested submenus, checkbox/radio menu actions and overlay stacking APIs remain distinct Mantine capabilities. |
| Catalogue examples | Added vertical ButtonGroup, mixed-disabled and checked-disabled choices, automatic RTL tab activation, clipboard failure/retry, retained-content Skeleton, drawer edges and end-to-end form examples. | Static examples and automated DOM checks do not establish how a physical device or screen reader presents every combination. |

## Complete Mantine Core inventory

Each row describes the primary job of a Mantine family. **Direct** means Keel ships that job, even when Mantine has more styles or behaviour. **Partial** means a related Keel component or native mode covers a material part of it and callers must supply the rest. **Missing** means there is no packaged Keel equivalent for that job. Native HTML, CSS and small compositions are identified where they make an additional wrapper low value. Counts refer to these rows, not to the number of components worth building.

| Mantine area | Direct | Partial | Missing | Total |
| --- | ---: | ---: | ---: | ---: |
| Layout | 5 | 2 | 4 | 11 |
| Inputs | 14 | 3 | 8 | 25 |
| Combobox and selection | 4 | 3 | 4 | 11 |
| Buttons | 4 | 1 | 2 | 7 |
| Navigation | 6 | 1 | 2 | 9 |
| Feedback | 4 | 3 | 1 | 8 |
| Overlays | 8 | 1 | 6 | 15 |
| Data display | 7 | 3 | 6 | 16 |
| Typography | 5 | 1 | 3 | 9 |
| Miscellaneous | 4 | 1 | 7 | 12 |
| **Total** | 61 | 19 | 43 | 123 |

### Layout

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [AppShell](https://mantine.dev/core/app-shell/) | Partial | AppBar, PermanentDrawer, Drawer, BottomNavigation | Independent header, side panel and navigation. No shell coordinates fixed regions, responsive collapse, offsets and content padding. |
| [AspectRatio](https://mantine.dev/core/aspect-ratio/) | Missing | CSS aspect-ratio | A CSS declaration covers basic media frames. No reusable ratio container. |
| [Center](https://mantine.dev/core/center/) | Missing | Box with flex/grid styles | No named block/inline centring helper. Low cost to compose. |
| [Container](https://mantine.dev/core/container/) | Direct | Container | Centres content with gutters and a token maximum width. Mantine adds named sizes, fluid width and sizing strategy. |
| [Flex](https://mantine.dev/core/flex/) | Partial | Stack, Box | Row/column and gap cover basic flex layouts. Responsive direction, wrapping, alignment and justification require CSS. |
| [Grid](https://mantine.dev/core/grid/) | Direct | Grid and GridColumn | Auto-fit or explicit tracks, with child spans that respond to grid width. Offsets and reordering still require CSS. |
| [Group](https://mantine.dev/core/group/) | Direct | Stack with row direction | Wraps and centres items vertically. Child growth, equal distribution, justify and wrap policy need CSS. |
| [SimpleGrid](https://mantine.dev/core/simple-grid/) | Direct | Grid | Keel auto-fits columns from a minimum width. No first-class column-count breakpoints, separate row spacing or container-based configuration. |
| [Space](https://mantine.dev/core/space/) | Missing | CSS gap or margin | No spacer component. Usually redundant with Stack or Grid gap. |
| [Splitter](https://mantine.dev/core/splitter/) | Missing | — | No resizable, keyboard-adjustable panes, collapse controls or resize events. |
| [Stack](https://mantine.dev/core/stack/) | Direct | Stack | Vertical flow and a gap token. Per-instance align, justify and responsive spacing use CSS. |

### Inputs

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [AlphaSlider](https://mantine.dev/core/alpha-slider/) | Missing | — | No transparency control with checkerboard, gradient track and alpha value. |
| [AngleSlider](https://mantine.dev/core/angle-slider/) | Missing | — | No circular angle control, marks or angle-specific keyboard/scrub behaviour. |
| [Checkbox](https://mantine.dev/core/checkbox/) | Direct | Checkbox | Native selection, mixed DOM state, disabled, focus and reset. Missing labelled error/description layout, outline/light variants, card and indicator forms, and managed group values. |
| [Chip](https://mantine.dev/core/chip/) | Direct | FilterChip | Native checkbox or radio choice in a pill label, with checked, disabled, focus and form states. Use Chip for a removable label. |
| [ColorInput](https://mantine.dev/core/color-input/) | Partial | Input type=color | The platform can pick a colour. There is no packaged editable colour-string field with swatch, popover picker, format handling or eyedropper. |
| [ColorPicker](https://mantine.dev/core/color-picker/) | Missing | — | No embeddable saturation, hue, alpha and swatch picker. |
| [Fieldset](https://mantine.dev/core/fieldset/) | Direct | RadioGroup or native fieldset with ui-fieldset | Legend, grouped controls and native fieldset disabling work. Keel’s layout is borderless and wrapping. Mantine offers a general fieldset, radius and variant treatments. |
| [FileInput](https://mantine.dev/core/file-input/) | Direct | FileInput | Native single or multiple files, filename display, clearing, read-only presentation, native FormData and reset. The browser owns picker appearance. |
| [HueSlider](https://mantine.dev/core/hue-slider/) | Missing | — | No hue-specific rainbow track and colour value mapping. |
| [Input](https://mantine.dev/core/input/) | Direct | Input + Field | Native control with associated feedback, sections, busy state, required indicator, three appearances and size/radius presets. Mantine additionally exposes configurable wrapper-part order and a polymorphic base. |
| [JsonInput](https://mantine.dev/core/json-input/) | Missing | Textarea | No JSON-aware validation, formatting on blur or serialisation options. |
| [MaskInput](https://mantine.dev/core/mask-input/) | Missing | Input | HTML pattern can validate a final value. It does not provide a mask while typing, manage the caret or expose completion. |
| [NativeSelect](https://mantine.dev/core/native-select/) | Direct | NativeSelect | Native single/multiple values, optgroup, keyboard, reset, invalid styling, sections and shared input appearances. Mantine also supports data-driven option construction. |
| [NumberInput](https://mantine.dev/core/number-input/) | Partial | NumberField | Native number editing, min/max/step and browser steppers. No formatted editing with grouping, decimal scale, prefixes/suffixes, clamping policy or sustained step controls. |
| [PasswordInput](https://mantine.dev/core/password-input/) | Direct | PasswordInput | Native password field, password-manager hints and a labelled reveal button. A parent can control visibility. Accepted resets conceal the password by default. |
| [PhoneInput](https://mantine.dev/core/phone-input/) | Partial | Input type=tel | Can enter and submit telephone text. Country selector, international formatting, dialling code and extension handling are absent. |
| [PinInput](https://mantine.dev/core/pin-input/) | Missing | — | No segmented code entry with paste distribution, managed focus, masking and completion. |
| [Radio](https://mantine.dev/core/radio/) | Direct | Radio, RadioGroup | Native mutually exclusive values, keyboard, reset, visual sizes and invalid styling. Missing card/indicator variants, icon choices and a packaged per-option label/error layout. |
| [RangeSlider](https://mantine.dev/core/range-slider/) | Missing | Slider has one thumb | No low/high pair on one track, minimum gap or per-thumb labelling. Two independent ranges need ordering and keyboard rules. |
| [Rating](https://mantine.dev/core/rating/) | Direct | Rating | Whole stars, configurable maximum, checked/empty, disabled and keyboard focus. No fractional values, read-only display, clear-after-selection or custom filled/empty symbols. Hover highlights a target rather than previewing a fractional score. |
| [SegmentedControl](https://mantine.dev/core/segmented-control/) | Direct | SegmentedControl | Native radios supply single selection, arrows, submission and reset. The control supports horizontal and vertical layouts, disabled options and controlled values. It has no animated sliding indicator. |
| [Slider](https://mantine.dev/core/slider/) | Direct | Slider | Native one-thumb range, bounds, step, disabled and keyboard editing. Missing labelled ticks as a component, live value bubble, customised thumb, vertical controls where needed, and callback specifically for completion of a drag. |
| [Switch](https://mantine.dev/core/switch/) | Direct | Switch | Native on/off control, disabled, focus, sizes and invalid styling. No on/off track text, thumb icon or dedicated label/error wrapper. |
| [Textarea](https://mantine.dev/core/textarea/) | Direct | Textarea, TextareaAutosize | Both names render the same element. CSS field-sizing grows it where supported, with CSS height limits and manual vertical resize. No independent autosize switch or min/max row contract. |
| [TextInput](https://mantine.dev/core/text-input/) | Direct | TextField | Label, external/internal validation, hint, success, required, size/radius, leading/trailing sections, loading and variants. Clearable text can be composed using a trailing action. |

### Combobox and selection

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [Autocomplete](https://mantine.dev/core/autocomplete/) | Partial | Combobox | An editable input can show suggestions. On blur Keel restores the committed option and submits its ID. Mantine supports free text as the actual value. Filtering and result rendering are also different. |
| [Cascader](https://mantine.dev/core/cascader/) | Missing | — | No picker that moves through dependent option columns, displays the path and commits a branch or leaf. |
| [Combobox](https://mantine.dev/core/combobox/) | Partial | Combobox | Keel ships a single-choice widget with controlled selection/query/visibility, grouped options, built-in or external search, clear, read-only and lookup recovery. Mantine additionally exposes the store, arbitrary targets and compound option renderers. |
| [ComboboxPopover](https://mantine.dev/core/combobox-popover/) | Missing | Popover and Combobox | No arbitrary trigger with a reusable selection popover supporting single/multiple values, search and checks. |
| [Mentions](https://mantine.dev/core/mentions/) | Missing | — | No editable text with inline reference tokens, suggestion anchoring at the caret or mention insertion. |
| [MultiSelect](https://mantine.dev/core/multi-select/) | Direct | MultiSelect | Search multiple values, remove keyboard-accessible pills, keep disabled selections, submit repeated IDs and reset. Missing pill reordering, maximum counts and custom option/pill renderers. |
| [Pill](https://mantine.dev/core/pill/) | Direct | Chip | Label with an optional named removal button, keyboard focus and enlarged touch target. No public disabled-removal state, size scale or shared Pill.Group API. |
| [PillsInput](https://mantine.dev/core/pills-input/) | Partial | MultiSelect, Chip | MultiSelect coordinates committed pills, focus, deletion and a labelled search field. There is no independent inline pill-field building block for custom inputs. |
| [Select](https://mantine.dev/core/select/) | Direct | Select and Combobox | Select uses the styled Combobox for one choice and MultiSelect for multiple choices. NativeSelect provides the platform picker. In select-only mode arrows and typeahead highlight options, Enter/Space commit and Escape cancels. Mantine also supports rich option renderers and more indicator/scroll controls. |
| [TagsInput](https://mantine.dev/core/tags-input/) | Direct | TagsInput | Free-text tags support comma and Enter, multi-value paste, case-insensitive duplicates, deletion, native submission and reset. Suggestions, reordering and maximum counts would extend this workflow. |
| [TreeSelect](https://mantine.dev/core/tree-select/) | Missing | Tree | Tree can navigate a hierarchy. It has no field, selection popup, submitted values, checked descendants or selected pills. |

### Buttons

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [ActionIcon](https://mantine.dev/core/action-icon/) | Direct | IconButton, deprecated Fab alias | Named square control with loading, size/radius, tones and three variants. Missing light/default/transparent/white/gradient options. |
| [Button](https://mantine.dev/core/button/) | Direct | Button, ButtonGroup | Loading, six tones, three sizes, radius presets and solid/outline/ghost. Groups join horizontally or vertically. Mantine adds more emphasis variants, section/justification props, full-width and link rendering, compact sizes and static group sections. |
| [CloseButton](https://mantine.dev/core/close-button/) | Partial | IconButton and embedded close actions | An accessible named icon button can close a panel. No dedicated close glyph/control with a common size contract for tags, dismissals and overlays. |
| [CopyButton](https://mantine.dev/core/copy-button/) | Direct | CopyButton | Clipboard write, temporary success, failure callback and retry. Keel supplies a fixed icon button. Mantine lets a render function choose the trigger and exposes feedback timeout. Keel also ships CopyableCode. |
| [FileButton](https://mantine.dev/core/file-button/) | Missing | Native file input | No packaged button trigger paired with the file input, change callback and reset handle. |
| [Toggle](https://mantine.dev/core/toggle/) | Direct | ToggleButton | Pressed and released ARIA state, pointer/keyboard activation and disabled. Keel requires a parent-owned value. Mantine also supports an uncontrolled initial state, a size scale and active colour treatments. |
| [UnstyledButton](https://mantine.dev/core/unstyled-button/) | Missing | Native button with CSS | No reusable reset/polymorphic button. Native button semantics are available without adding a Keel API. |

### Navigation

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [Anchor](https://mantine.dev/core/anchor/) | Direct | Link | Native links and hover underline. Mantine adds an underline policy, typography options and alternate render targets. Keel’s decoration can already be overridden with CSS. |
| [Breadcrumbs](https://mantine.dev/core/breadcrumbs/) | Direct | Breadcrumbs | Labelled nav, ordered list and CSS slash separators. Caller supplies list items. No separator node or spacing prop comparable to Mantine’s. |
| [Burger](https://mantine.dev/core/burger/) | Missing | IconButton | No two-state navigation glyph tied to open/closed state. Catalogue mobile navigation is application code. |
| [NavLink](https://mantine.dev/core/nav-link/) | Direct | NavLink | Native links mark a current page. Native disclosures group nested destinations. Rows accept leading/trailing content and disabled destinations. A group and a navigable destination have distinct controls. |
| [Pagination](https://mantine.dev/core/pagination/) | Direct | Pagination | Real URLs, current page, ellipses, previous/next and narrow-width arrows. No configurable siblings/boundaries, explicit first/last buttons, hide-on-one-page policy or first-class label formatting. |
| [Stepper](https://mantine.dev/core/stepper/) | Partial | Stepper | Shows upcoming, current and completed steps. No built-in click-to-select steps, per-step panels, loading icon, selection rules or vertical arrangement. |
| [TableOfContents](https://mantine.dev/core/table-of-contents/) | Missing | — | No heading collection and scroll-position tracking with an active contents link. |
| [Tabs](https://mantine.dev/core/tabs/) | Direct | Tabs | Both orientations, manual/automatic activation, disabled items, roving focus and RTL keys. Only one visual treatment. Missing pills/outline, opposite-edge placement, optional deactivation, loop policy and unmounting inactive panels. |
| [Tree](https://mantine.dev/core/tree/) | Direct | Tree, TreeItem | Single selected ID, expansion, disabled items, links, leading content and roving keyboard focus. Missing checked/multiple/range selection, connector lines and drag/drop support. TreeView separately provides simple disclosure navigation. |

### Feedback

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [Alert](https://mantine.dev/core/alert/) | Direct | Alert | Semantic tones, status glyph, rich body and optional action. Mantine adds named variants, custom icon/title and dismiss control. Keel renders a div and permits an explicit role. Mantine defaults to alert; document when a dynamic Keel message should announce itself. |
| [EmptyState](https://mantine.dev/core/empty-state/) | Direct | Empty | Title, icon, description and action. Missing size and side-alignment options, optional indicator background and filled/light treatments. Keel’s fixed h2 also matters when embedding an empty state inside an existing heading hierarchy. |
| [Loader](https://mantine.dev/core/loader/) | Partial | CircularProgress without value | A labelled indeterminate spinner works today. No standalone choice of bars, dots or oval loader, or consistent inline loader sizing for buttons and fields. |
| [Notification](https://mantine.dev/core/notification/) | Partial | ToastViewport, useToasts, createToastStore | Keel queues, announces, pauses and dismisses toasts. No standalone Notification surface with explicit title/body, loading state, custom icon and optional close button. The toast currently derives the title from the message text. |
| [Progress](https://mantine.dev/core/progress/) | Direct | Progress | Native labelled determinate/indeterminate progress. No multi-section composition, per-section label/colour, stripe or animated-stripe options. |
| [RingProgress](https://mantine.dev/core/ring-progress/) | Partial | CircularProgress | One labelled SVG value or indeterminate ring. Missing multiple sections, central label, per-section tooltip, start angle and section gaps. |
| [SemiCircleProgress](https://mantine.dev/core/semi-circle-progress/) | Missing | — | No half-ring with direction and label placement. |
| [Skeleton](https://mantine.dev/core/skeleton/) | Direct | Skeleton | Five placeholder shapes, pulse/still, reduced motion and a retained-child reveal mode. Inline dimensions and radius are customisable through CSS. |

### Overlays

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [ActionBar](https://mantine.dev/core/action-bar/) | Missing | — | No contextual action strip with open/close state and grouped actions. |
| [Affix](https://mantine.dev/core/affix/) | Missing | Box with fixed CSS | Simple fixed placement is easy to compose. No packaged positioning/portal utility. |
| [Dialog](https://mantine.dev/core/dialog/) | Direct | FloatingDialog | A non-modal native dialog with a fixed floating position, title, optional footer, controlled opening and close action. Mantine adds position/size/transition props. |
| [Drawer](https://mantine.dev/core/drawer/) | Direct | Drawer | Native modal panel, focus, dismissal and scrollable content. Logical start/end and top/bottom edges are available. No first-class offset/size presets or stack manager. |
| [FloatingIndicator](https://mantine.dev/core/floating-indicator/) | Missing | — | No indicator that measures an active target and animates between targets. |
| [FloatingWindow](https://mantine.dev/core/floating-window/) | Missing | — | No movable/resizable non-modal window with controlled dimensions and placement. |
| [HoverCard](https://mantine.dev/core/hover-card/) | Direct | HoverCard | Interactive children stay available across trigger and panel hover/focus. Touch can open using the button. Mantine offers additional trigger configuration and positioning controls. |
| [LoadingOverlay](https://mantine.dev/core/loading-overlay/) | Partial | Backdrop + CircularProgress | Visual pieces exist. Backdrop is fixed and aria-hidden. There is no target-relative busy overlay, shared visibility prop or documented focus/interaction policy for the covered region. |
| [Menu](https://mantine.dev/core/menu/) | Direct | Menu | Grouped actions, leading/trailing content, danger/disabled items, arrows, typeahead and parent-controlled opening. Remaining differences include links, selectable checkbox/radio items, context menus and nested submenus. |
| [Menubar](https://mantine.dev/core/menubar/) | Missing | Menu | A row of independent menus does not coordinate arrow navigation and focus between menu triggers. |
| [Modal](https://mantine.dev/core/modal/) | Direct | Dialog, ConfirmDialog | Native modal focus containment, focus return, controlled/imperative opening, cancel, backdrop policy, footer, and pending destructive confirmation. No named size/full-screen API, configurable overlay props or stack coordination. |
| [Overlay](https://mantine.dev/core/overlay/) | Direct | Backdrop | Fixed decorative scrim. No first-class bounded overlay, centred child layout, blur or gradient configuration. Colour can already be themed. |
| [Popover](https://mantine.dev/core/popover/) | Direct | Popover | Controlled or native visibility, disabled/initial opening, imperative ref, twelve placements, flipping and detached-anchor dismissal. No optional arrow, configurable focus trap, arbitrary render target or general match-width prop. |
| [Tooltip](https://mantine.dev/core/tooltip/) | Direct | Tooltip | Hover and keyboard focus, independent delays, controlled opening, Escape, disable and placement. No rich label node, arrow, pointer-following mode or group delays. |
| [Tour](https://mantine.dev/core/tour/) | Missing | — | No guided sequence with anchored steps, spotlight, focus and navigation. |

### Data display

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [Accordion](https://mantine.dev/core/accordion/) | Direct | Accordion | Native details, open state, keyboard activation, chevron and focus. HTML name can group disclosures exclusively. No shared controlled group value, disabled item behaviour, arrow navigation between headers, custom chevron placement or contained/filled/separated variants. |
| [Avatar](https://mantine.dev/core/avatar/) | Direct | Avatar, AvatarGroup | Image, named fallback after failure, reset on new URL and overlapping group. No automatic initials/name colour, per-instance size scale, image-props API or named variant choices. |
| [BackgroundImage](https://mantine.dev/core/background-image/) | Missing | CSS background-image | No packaged cover image surface with radius. Usually simple CSS. |
| [Badge](https://mantine.dev/core/badge/) | Direct | Badge | Filled, light and dot in six semantic tones. Missing outline/transparent/white/default/gradient variants, circle, full-width and dedicated leading/trailing sections. |
| [Card](https://mantine.dev/core/card/) | Direct | Card | Article with themed surface, border, padding, hover hooks and shadow. No Card.Section for an edge-to-edge image/header, horizontal orientation or per-instance border/shadow presets. |
| [ColorSwatch](https://mantine.dev/core/color-swatch/) | Missing | — | No swatch with transparency checkerboard, foreground content and configurable shadow. |
| [DataList](https://mantine.dev/core/data-list/) | Missing | Native dl/dt/dd | List and Table are different structures. No styled semantic term/value list with horizontal/vertical alignment and optional dividers. |
| [Image](https://mantine.dev/core/image/) | Partial | Native img, ImageList, Avatar | Images render and ImageList fits children to column width. No general image component with sizing/fit and fallback URL on failure. Avatar’s fallback is scoped to avatars. |
| [Indicator](https://mantine.dev/core/indicator/) | Direct | Indicator | An anchored dot or capped count identifies a child element. Includes semantic tones, accessible status text and configurable zero display. No processing animation or arbitrary position selection. |
| [Kbd](https://mantine.dev/core/kbd/) | Missing | Native kbd | No styled keyboard-key token. Low-cost typography primitive. |
| [NumberFormatter](https://mantine.dev/core/number-formatter/) | Direct | NumberFormatter | Uses Intl.NumberFormat for locale-aware currency, percentages, grouping, notation and precision. Supports number, bigint and optional prefix/suffix. |
| [OverflowList](https://mantine.dev/core/overflow-list/) | Missing | — | No component measuring available rows/items and moving excess items into an overflow affordance. |
| [RollingNumber](https://mantine.dev/core/rolling-number/) | Missing | — | No animated numeric display with formatting and live-region options. |
| [Spoiler](https://mantine.dev/core/spoiler/) | Partial | Accordion | Can hide and reveal a whole section. No height-capped preview with show-more/show-less controls. |
| [ThemeIcon](https://mantine.dev/core/theme-icon/) | Partial | Icon | Renders a labelled or decorative SVG. No standard coloured backing surface with size, radius and named variants for an arbitrary icon. |
| [Timeline](https://mantine.dev/core/timeline/) | Direct | Timeline | Ordered list with markers and connecting line. No active step/segment, distinct markers per item, opposite alignment or per-item line styles. |

### Typography

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [Blockquote](https://mantine.dev/core/blockquote/) | Missing | Native blockquote | No styled quote, source attribution and icon treatment. |
| [Code](https://mantine.dev/core/code/) | Partial | CopyableCode | Inline and multiline code with a clipboard action. No plain styled inline/block code component without the action. Plain HTML code/pre is available. |
| [Highlight](https://mantine.dev/core/highlight/) | Direct | Highlight | Case-insensitive literal matching with semantic mark elements. Multiple independent search terms would require a wider API. |
| [List](https://mantine.dev/core/list/) | Direct | List, ListItem | Styled unmarked ul/li. No ordered rendering, configurable marker/icon, nested marker treatment, start/reversed or first-class item spacing. |
| [Mark](https://mantine.dev/core/mark/) | Missing | Native mark | No themed mark wrapper. Native highlight remains usable. |
| [Table](https://mantine.dev/core/table/) | Direct | Table and DataTable | Numeric cells, optional stripes, column dividers and sticky headers. DataTable adds sorting, paging and pending/error/empty states. Caption placement and additional border treatments require CSS. |
| [Text](https://mantine.dev/core/text/) | Direct | Typography | Body, caption and label styles with a choice of text element. Missing per-instance size scale, truncation, line clamp, gradient and wrap options. |
| [Title](https://mantine.dev/core/title/) | Direct | Typography as h1–h6 | Heading semantics independent of visual variant. Only heading/display styles. No per-level title scale, clamp or wrap options. |
| [Typography](https://mantine.dev/core/typography/) | Missing | Keel Typography styles one element | Mantine’s wrapper styles a whole rich-text subtree including headings, lists, tables, quotations and code. Rendering one Keel paragraph/heading does not style supplied HTML content. |

### Miscellaneous

| Mantine family | Coverage | Keel counterpart | Behaviour and styles to account for |
| --- | --- | --- | --- |
| [Box](https://mantine.dev/core/box/) | Direct | Box | Div with classes, style and typed custom properties. No polymorphic render target or shorthand/responsive style props. |
| [Collapse](https://mantine.dev/core/collapse/) | Partial | Accordion | Native disclosure covers open/closed content. No standalone animated horizontal/vertical collapse with mount policy and transition callbacks. |
| [Divider](https://mantine.dev/core/divider/) | Direct | Divider | Horizontal hr with themeable width/colour. No vertical orientation, label/placement or named line styles. |
| [FocusTrap](https://mantine.dev/core/focus-trap/) | Missing | Dialog provides native modal containment | No reusable trap for another surface. Native dialog already solves the modal use case. |
| [Marquee](https://mantine.dev/core/marquee/) | Missing | — | No continuous scrolling strip with pause, orientation and edge fades. |
| [Paper](https://mantine.dev/core/paper/) | Direct | Paper | Tokenised background, padding, border, radius and shadow. No named per-instance radius/shadow/border options. CSS variables can already customise these. |
| [Portal](https://mantine.dev/core/portal/) | Missing | React DOM createPortal | Keel uses the native top layer for modal/popover stacking. No general portal target/reuse wrapper. |
| [ScrollArea](https://mantine.dev/core/scroll-area/) | Missing | Native overflow, DataTable scroll region | Native scrolling exists. No general custom scrollbars, overflow notifications or scroll-position API. |
| [Scroller](https://mantine.dev/core/scroller/) | Missing | — | No horizontal scroller with previous/next controls, edge indicators and drag scrolling. |
| [Toolbar](https://mantine.dev/core/toolbar/) | Missing | ButtonGroup | ButtonGroup supplies a visual group. It has no toolbar keyboard model, orientation-aware focus or loop policy. |
| [Transition](https://mantine.dev/core/transition/) | Missing | CSS transitions and reduced-motion tokens | No general mount/unmount transition with entry/exit callbacks and configurable timings. |
| [VisuallyHidden](https://mantine.dev/core/visually-hidden/) | Direct | VisuallyHidden and ui-visually-hidden | Accessible text hiding exists as a span helper and a CSS class. Keel’s helper takes only children. Mantine exposes the underlying span props. |

## Keel components that a Mantine-first list can obscure

| Keel components | What they already do | State or style gap worth tracking |
| --- | --- | --- |
| Theme | Scopes auto/light/dark and three densities through CSS. Native HTML and stateless React adapters can share the theme. | The public hooks for the changed families are documented in the package README. Mantine’s provider also offers per-component defaults, variants and styles. Keel can expose its own extension points without requiring a React provider for native HTML. [Keel layout adapters](../../packages/ds/src/presentation/theme.tsx) · [Mantine styling](https://mantine.dev/styles/styles-api/) |
| DatePicker, TimePicker, DateTimePicker | Native date, time and local date-time inputs accept constraints, reset and submit through HTML. Catalogue examples include disabled, invalid and read-only. | The browser owns the picker popup and its appearance. Field can supply the associated label, hint and validation message. A custom calendar, range selection and locale-specific popup theming would be a separate comparison with Mantine Dates. [Native picker adapters](../../packages/ds/src/presentation/date-picker.tsx) |
| AppBar, PermanentDrawer, BottomNavigation, ImageList, Masonry | Provide persistent page chrome, current-link styling, a responsive image grid and multicolumn masonry. | A full shell must coordinate narrow/wide navigation and content offsets. ImageList has no item loading/failure fallback. Masonry uses column reading order, which matters if someone expects row-major navigation. [Layout CSS](../../packages/ds/src/css/layout.css) · [Masonry implementation](../../packages/ds/src/presentation/masonry.tsx) |
| ConfirmDialog, SpeedDial | ConfirmDialog provides a destructive action with pending text and status. SpeedDial displays arbitrary actions through a native Popover. | Ordinary and confirmation actions now share the loading treatment. SpeedDial buttons/links belong to the caller, so its actions do not inherit Menu’s arrow navigation or disabled-item model. [Confirmation](../../packages/ds/src/react/confirm-dialog.tsx) · [SpeedDial](../../packages/ds/src/react/speed-dial.tsx) |
| TreeView, TransferList | TreeView uses links and native disclosure. TransferList exposes two lists with native checkboxes and enables each move action when its side has a selection. | TreeView should retain normal Tab navigation. TransferList offers no empty-side message, disabled individual item, filter or custom side labels. Those matter more if it is used for large or permission-constrained lists. [TreeView](../../packages/ds/src/presentation/tree-view.tsx) · [TransferList](../../packages/ds/src/react/transfer-list.tsx) |
| CopyableCode, Instant | CopyableCode handles inline/block layouts and copy feedback. Instant handles absolute/relative times, deadline expiry, invalid input and an absolute-time tooltip. | The catalogue now demonstrates clipboard failure and retry. Instant already has a configurable invalid label and locale/time-zone inputs. Its tooltip shares the placement and presentation limits above. [CopyableCode](../../packages/ds/src/react/copyable-code.tsx) · [Instant](../../packages/ds/src/react/instant.tsx) |
| DataTable, LineChart, BarChart, Sparkline, Table bar chart, UPlot | DataTable adds sorting/paging to Table. The canvas charts can display the underlying data and respond to appearance changes. Sparkline is a separate SVG implementation with an empty slot. Table bar chart renders native rows with values. UPlot is a low-level plotting adapter. | DataTable now supports an empty result and a recovery action. The table-based bar chart renders no explanatory row for empty data, while the canvas chart has explicit empty copy. Hosts supply asynchronous data and choose the recovery action. Keep charts outside the Core coverage count. [DataTable](../../packages/ds/src/react/data-table.tsx) · [Canvas charts](../../packages/ds/src/react/line-chart.tsx) · [SVG sparkline](../../packages/ds/src/presentation/sparkline.tsx) · [Table chart](../../packages/ds/src/presentation/table-bar-chart.tsx) |

Mantine also exports building blocks below the navigation-page level. InputBase combines input and wrapper behaviour for custom controls. ModalBase exposes shared modal internals. Keel offers Field as a render callback and the native dialog as a higher-level widget. Compound APIs account for meaningful gaps even when the parent family is present. For example, Mantine Menu supports checkbox/radio items, groups, search and context menus, and Table exposes a reusable scroll container. Keel’s table scrolling is currently part of DataTable. [Mantine Input](https://mantine.dev/core/input/) · [Mantine Menu](https://mantine.dev/core/menu/) · [Mantine Table](https://mantine.dev/core/table/) · [Published component exports](https://unpkg.com/@mantine/core@9.8.3/lib/components/index.d.ts)

## Potential next steps

1. **Check the new interactions with assistive technology and physical touch.** Start with a multi-select whose choices include a locked value, a rejected save and focus travel into a hover card. The automated checks cover DOM state, keyboard and emulated touch. A real device and screen reader can establish whether the sequence is understandable in practice.
2. **Try the dashboard filter in a consuming screen.** The catalogue demonstrates select-only status, reporting period and tags submitted together. A consuming dashboard can establish which defaults, locales and filter persistence it needs.
3. **Choose the next gap from that screen.** RangeSlider adds two related bounds. Nested or checkable menus would extend the current action menu.

## Verification and limits

- **Build and architecture.** `npm run build` type-checked the package, catalogue and tests and produced the Vite bundle. The package layer check passed, including its check for `useState` in component implementations.
- **Browser component integration.** All 63 Chromium component tests passed. The selection tests use real form elements and native FormData. They cover an owner rejecting changes, replacing options, cancelling a form reset and changing the controlled value during the reset event. Menu and tooltip tests exercise a parent that declines a dismissal. [Regression tests](../../packages/ds/src/react/selection-states.spec.tsx)
- **Local end-to-end.** All 65 Chromium catalogue tests passed against the local Vite application, including axe checks on the 90 catalogue pages in light and dark previews. The save and lookup examples use simulated responses. The input, form submission, focus, layout and accessibility attributes are real browser behaviour. [Catalogue workflows](../../apps/ds-catalogue/tests/component-states.spec.ts) · [Accessibility scan](../../apps/ds-catalogue/tests/accessibility.spec.ts)
- **Cross-browser.** The selection, overlay, control and component-state suites passed 87 cases across Chromium, Firefox and WebKit (29 per browser). They include keyboard focus moving into a hover card and returning on Escape, tap activation with emulated touch, and all four drawer edges in both text directions. On macOS WebKit the link-navigation test uses Option+Tab, matching the behaviour observed with a plain HTML link.
- **Dashboard controls.** Five workflows ran in each of Chromium, Firefox and WebKit, including correction of an invalid selection through the styled dropdown. They covered submitting and resetting the combined filter, password reveal, native sidebar disclosure and navigation, number and indicator display, and selecting a status by emulated touch. [Dashboard workflow tests](../../apps/ds-catalogue/tests/dashboard-controls.spec.ts)
- **Reporting and direct imports.** The filter/search/sort, container-width layout and local file selection/clear/reset workflows passed in Chromium, Firefox and WebKit. A separate consumer build imported every component using the exact snippet from its catalogue page. [Report workflows](../../apps/ds-catalogue/tests/report-controls.spec.ts)
- **Original defects and visual comparison.** A separate Chromium fixture using the public package recorded Apple/`a` followed immediately by Banana/`b` after the parent changed the value. The external field retained `aria-invalid="true"` and its description ID, and the empty table displayed “No results.” without a pager. The comparison image above shows the actual Keel and Mantine components in light and dark mode. The measurements apply to the illustrated specimens.

Physical devices, screen-reader announcements and a deployed consuming application remain outside this verification.
