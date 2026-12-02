# Keel component audit

The standalone catalogue exposes 90 component pages. The [Mantine Core comparison](mantine-core-audit.md) records current coverage and verification. IconButton replaces the Fab catalogue entry. StatCard and its collection have been removed. The package now exposes its native stylesheet and stateless React presentation components separately.

## Ownership across the catalogue

A native element can have substantial behaviour of its own. A select opens, receives keyboard input, submits and resets without an application state machine. A controlled component can request a change while its parent decides whether to accept it. Local reducers are for the additional state the design system itself must remember between events.

| Catalogue components | Lowest implementation that provides the behaviour |
| --- | --- |
| Button, ButtonGroup, IconButton, Input, NumberField, Textarea, TextareaAutosize, Select, Slider, Checkbox, Radio, Switch, RadioGroup, DatePicker, TimePicker, DateTimePicker | Native controls, labels, grouping and CSS. The browser handles editing, selection, focus, validation, disabled and read-only behaviour where supported, form submission and reset. The optional mixed checkbox uses the native DOM property. |
| Rating, Field, TextField | Rating is a native radio group. CSS derives star fills from the checked input. The React helpers generate repeated markup, labels, hints and error associations. A parent may control the value. |
| Accordion, TreeView | Native details and summary handle open, close and keyboard activation. TreeView recursively renders that markup from its nodes. |
| Theme, Box, Container, Stack, Grid, Paper, Card, AppBar, Divider, List, ListItem, Timeline, ImageList, Table, Typography, VisuallyHidden, PermanentDrawer, Masonry | HTML and CSS supply the layout. The React adapters translate props into elements, classes and attributes. Responsive changes, schemes and density run through CSS. |
| Link, Breadcrumbs, BottomNavigation, Pagination, Stepper | Native links navigate. Page links, ellipses, completed steps and the current step are functions of props. |
| Badge, Chip, Alert, Progress, CircularProgress, Skeleton, Empty, Icon, AvatarGroup, Backdrop | Presentation components. Progress uses native progress or a derived SVG ring. Chip deletion and alert actions notify the parent. AvatarGroup positions sibling avatars with CSS. Skeleton shape and animation come from attributes, with a reduced-motion override. |
| ToggleButton | The parent supplies pressed; the button requests the next value. CSS reads aria-pressed for the visual treatment. |
| Sparkline, Table bar chart | Pure SVG or table markup from data. Empty and single-point displays are derived from props. The browser handles sizing and colour changes. |
| Popover, SpeedDial | Native popover targets, toggle events, Escape and light dismissal. The React adapter supplies positioning, optional initial opening and a public ref. SpeedDial composes that adapter. |
| FloatingDialog | A native non-modal dialog opens through a controlled prop or the invoker. The background stays available. |
| Dialog, Drawer, ConfirmDialog | Native modal dialog, with a controlled owner or imperative visibility ref. Confirmation and pending status come from props. See the fallback gesture below. |
| Menu, Tabs, Tree, TreeItem, Combobox, MultiSelect, HoverCard, Tooltip, ToastViewport, Avatar, CopyButton, CopyableCode, Instant, DataTable, TransferList, LineChart, BarChart, UPlot | These families require additional behaviour or an external rendering resource. Their individual owners and events are listed below. |

## State and event inventory

| Family | States, events and ownership |
| --- | --- |
| Tabs | The reducer tracks the keyboard tab stop and uncontrolled selection. A parent may own selection, including an explicit empty selection. Focus, activation and item changes are distinct events. Arrows, Home and End skip disabled tabs. Manual navigation moves focus. Automatic navigation also requests activation. A parent can reject a request. Removed or disabled items are reconciled. |
| Tree | Expanded and selected IDs are props. Requests identify pointer or keyboard input. The reducer tracks the visible tab stop and ancestry for the selection. Collapsing a branch, removing an item or disabling it reconciles the tab stop against the rendered tree. Expansion-only items, selectable branches and native links have distinct activation behaviour. |
| Dashboard display and navigation | NumberFormatter derives text from the value, locale and formatting options. Indicator derives its dot or count from props. NavLink uses links and native details/summary. SegmentedControl uses native radios for selection, keyboard navigation, submission and reset. |
| PasswordInput | A reveal or conceal request reaches the visibility reducer or controlled owner. The password stays in the same native field. A non-cancelled form reset requests concealment. |
| TagsInput | The reducer tracks the draft, composition and uncontrolled tags. It trims and deduplicates additions, commits typed or pasted tags, removes a tag and resets to defaults. Controlled owners can decline a request. Only committed tags are submitted. |
| Combobox | Separates committed value, editable query, composition text and open popup with an optional active option. Typing, composition start/end, arrows, commit, rejected change, Escape, Tab, blur, light dismissal, option removal, disabling and native form reset each have an explicit path. A controlled parent can accept the text and selection independently. Only the committed value is submitted. |
| Menu | Closed, or open with a keyboard target and typeahead prefix. Opening from above/below, pointer focus, arrows, Home/End, timed prefix search, item removal, activation and dismissal update the relevant state. The browser owns the actual popup. |
| MultiSelect | The membership reducer handles adding, removing, clearing, resetting and reconciling selected values. The shared Combobox handles typing and option navigation. A controlled parent can reject a membership change. |
| HoverCard | Pointer and keyboard focus can each keep the card open while focus moves into its content. A leave timer closes the card after both sources leave. Escape and touch activation send explicit dismissal or opening requests. |
| Tooltip and timestamp tooltip | Hidden, waiting for hover, visible, waiting to leave, or suppressed after Escape. Pointer enter/leave, focus/blur, elapsed delay, disable and dismiss are distinct events. Leaving one interaction source keeps the tooltip visible while the other is active. Timers and listeners are cleaned up. |
| Native overlays | Popover open/close is observed from the element. Dialog show, cancel, close, controlled prop changes, explicit invoker, close button, native form dismissal and backdrop dismissal respect the owner and restore focus. Where native backdrop dismissal is unavailable, the fallback reducer distinguishes pointer-down on the backdrop from release or cancellation. |
| Toasts | Events enqueue, dismiss, expire, pause/resume and change document visibility. The newest three are visible. Hover, focus and a hidden document independently pause countdowns. Queued notifications keep their remaining time. React uses useToasts. The external store uses the same pure reducer and can operate without a mounted viewport. |
| CopyButton and CopyableCode | Idle, writing and copied. Successful writes show temporary feedback, failures allow retry, and changing the value or unmounting invalidates an in-flight write. Only the current attempt may display success. |
| Avatar | A URL starts with an image. Load failure switches to the supplied fallback. Changing the URL starts a fresh attempt. Without a URL, the fallback renders directly. |
| Instant | Fixed times render directly. Relative times use a clock reducer that receives ticks, supports a pinned reference time and stops the interval on cleanup. A deadline crossing can change the label to expired. Invalid input uses the supplied fallback label. |
| TransferList | The reducer records checked IDs. A move requests a new membership list from the parent and clears the checkmarks. Removed items are pruned. Identical item IDs in separate list instances do not share labels. |
| DataTable | The reducer owns sort column, direction and page. Sorting changes direction or column and returns to the first page. Paging respects the available rows. Losing the current page or sortable column reconciles the state. |
| Canvas charts and UPlot | Empty, populated and single-point layouts derive from data. An appearance measurement event supplies the CSS palette for the canvas. Resizing, replacing data or changing plotting options updates the uPlot instance. The instance, resize observer and DOM references are external resources cleaned up by effects. The chart’s data table uses native disclosure. |

The browser handles native states such as hover, keyboard focus, pressed pointer, disabled control and disclosure without duplicating them in React. The reducer check runs with the test suite. It detects useState in package implementation files and checks hook imports and dependency direction in the presentation layer.

### Internal popup helpers

Menus, popovers, comboboxes and tooltips share `usePopupPosition`. React renders a unique CSS anchor name on the trigger or its stationary wrapper and the matching reference on the popup. CSS handles placement, reading direction and flipping near a viewport edge. React's `onBeforeToggle` starts or stops observation. The hook disconnects its observer when the popup closes or the component unmounts. An observer is needed because the component must actually dismiss a popup when its anchor scrolls out of view.

`fallback-position.ts` measures rectangles and sets fixed coordinates for browsers without the necessary positioning features. `native-popover.ts` handles initial opening and disabling for native invokers. `tooltip-anchor.tsx` shares one reducer-backed React component between Tooltip and Instant. It listens for Escape at document level because a tooltip opened by hovering can have keyboard focus elsewhere. The shared visibility handle is a TypeScript interface exported from the dialog module.

## Visual and interaction findings

| Component | What changed and what was checked |
| --- | --- |
| Accordion | Opening a short, centred example used to change its width and move the heading in both directions. The heading now stays put as the content opens underneath it. Its position and width each changed by zero pixels when toggled at 390px and 1280px. |
| Popover and SpeedDial | The popover is attached to a stationary wrapper, so hovering the button leaves the open panel in place. The speed dial keeps its actions in a column throughout opening and closing. Frame-by-frame checks cover both transitions. |
| Drawer and ConfirmDialog | Clicking the backdrop closes the default examples and restores focus. A press that starts inside the panel and ends outside is treated separately. A pending confirmation can be dismissed without confirming again. A controlled owner can decline a close request, and callers can explicitly opt out of backdrop dismissal. |
| Combobox, Radio and Rating | The results panel spans the input. Radio circles and label text align vertically. Rating displays stars, with a visible focus ring on the active star. The underlying native radios still support arrow keys, form submission and reset. |
| Chip, IconButton and CopyButton | The removable chip is 28px tall in the Mantine-style theme. Its cross retains a 44px touch target. IconButton uses the proportions of the copy action, with a centred 16px icon. CopyButton now renders IconButton. The previous Fab import and catalogue link still resolve. |
| Alerts, avatars and skeletons | A wrapped alert keeps its icon level with the first line. AvatarGroup overlaps labelled avatars. Skeleton shows text, avatar, image, button and block shapes, individually and in a profile example. Each shape supports pulse and still modes, and reduced motion stops the pulse. |
| Tree and TreeView | Both entries remain. TreeView renders grouped links in native disclosures. Tab moves between summaries and visible links. Tree supports arrow-key navigation, expansion and selection. Collapsed child nodes are hidden visually and excluded from keyboard navigation. |
| Data and navigation | Table sorting has a visible cue and exposes its direction to assistive technology. Pagination stays within narrow previews. Single-point charts use the date of the actual observation, and changing to dark mode redraws readable chart axes. |
| Catalogue layout | The mobile component index remains accessible at the bottom of long pages. Typography, density and colour scheme are inherited inside nested previews. The StatCard and StatCards entries and implementations were removed. |

![Before-and-after catalogue screenshots showing accordion placement, chip padding and keyboard focus on a star](visual-audit.png)

## Original verification

The local Vite catalogue was exercised through its sidebar and component pages in desktop Chromium and at a mobile viewport. Examples were opened, selected, focused, dismissed and reset where applicable. The original overflow check visited the 78 pages available at the time, including their variant previews, at 320px, 390px and 1280px. The current comparison records the follow-up verification.

- After the internal popup refactor, the layer check, 48 Chromium component tests and 45 of 47 catalogue tests passed. The browser workflows cover real native form submission and reset with JavaScript disabled, clipboard feedback, notifications, charts and keyboard interactions.
- The overlay, interactive layout and selection suites passed 78 cases across Chromium, Firefox and WebKit. They exercised all 12 popup placements in both text directions, switching direction while open, flipping near a screen edge, dismissal when the anchor scrolls away, and the measured positioning fallback.
- Both catalogue accessibility scans passed in Chromium after the default theme update, including validation copy in light mode and links in dark mode. Screen-reader sessions, physical touch devices and operating-system picker windows were outside the verification performed.
