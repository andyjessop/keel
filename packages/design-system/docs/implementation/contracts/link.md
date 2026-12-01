# Link: frozen contract (attempt link-1)

Status: revision 2 built (decision 11: the `ui-navigate-request` navigation request, D-071). Revision 1 was drafted and implemented in one pass by the family worker. Not frozen by the orchestrator. Source pin: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Brief: `docs/component-kit/components/link.md`.

## 1. Identity

- Tag: `ui-link` (element, `src/elements/link.ts`). Behaviour: `attachLink(root, options)` in `src/behaviours/link/index.ts`.
- Owned public part: `link`, marked `data-ui-part="link"`.
- Closest integrated family: **button** (press phases through `src/internal/press.ts`, the same handle shape, the same `autoFocus` once-per-element rule, and the same `excludeFromTabOrder` and `preventFocusOnPress` names). Its D-006 (native click is the activation authority), D-022 (press source differences) and D-043 notes apply.
- Dependencies: the shared foundation only (`controller`, `machine`, `press`, `state`, `events`, `scope`). No React, Redux or router package.

## 2. Anatomy

```html
<!-- Navigating link: the native anchor is the navigation owner. -->
<ui-link><a href="/settings" data-ui-part="link">Settings</a></ui-link>

<!-- Plain HTML, no element: the anchor itself is the part. -->
<a href="/settings" data-ui-part="link">Settings</a>

<!-- Link without a destination: an ordinary element that the controller gives the link role. -->
<ui-link><span data-ui-part="link">Docs</span></ui-link>
```

Initialisation in JavaScript: `document.querySelector('ui-link').options = { disabled: true }`, or `const handle = attachLink(anchor, { disabled: true, onAction(detail) {…} })`. Element options come from attributes (`disabled`, `auto-focus`, `exclude-from-tab-order`, `prevent-focus-on-press`) and the `.options` snapshot; the snapshot is the base for the base class's precedence rules.

## 3. Decisions

Source references are to the pinned files: `Link.tsx` (react-aria-components), `useLink.ts`, `openLink.tsx`, `usePress.ts` and `useFocusable.tsx` (react-aria, same commit).

1. **Navigation stays native.** An enabled link with an `href` is a native `<a>`. The controller never writes `href`, `target`, `rel`, `download`, `hreflang`, `ping` or `referrerpolicy`, and it never prevents an enabled click. The source passes these through (`useLink.ts:94`, `:98–105`; `Link.tsx:129`). Its default router is native (`openLink.tsx:37–41`, `:211–215`), so no router code runs. Revision 2 adds a hook that the source does not have (decision 11), and it cancels only when a host asks. *Built.*
2. **Destination test.** A link navigates when it is an HTML `<a>` with an `href` attribute (`hasDestination`). The source chooses `'a'` only when `href && !isDisabled` (`Link.tsx:102`). Keel moves the disabled test to the `disabled` option, so a disabled anchor keeps its `href` (brief LINK-003) and is blocked, not replaced. **Difference**: an empty `href=""` is treated as a destination (native behaviour). The source treats it as no destination. *Built.*
3. **Disabled.** Written as `aria-disabled="true"` (`useLink.ts:101`) and the `disabled` state token. The source also drops `tabIndex` (`useFocusable.tsx:116–118`); Keel writes `tabindex="-1"` instead, because the disabled anchor must stay out of the Tab order and keep its href. Mouse focus is prevented by forcing `preventFocusOnPress` while disabled. **Difference**: the source's disabled `span` is not focusable at all, whereas Keel's is focusable by script. Primary clicks are blocked by the press service, which stops the click (the source does the same for primary clicks, `usePress.ts:463–464`). **Difference**: the middle-click (`auxclick`) is also cancelled while disabled, because an anchor would otherwise open a new tab; the source's span has no such behaviour. *Built.*
4. **Link without a destination.** The controller writes `role="link"` only when the host has no other role (`useLink.ts:76–79`), `tabindex="0"` when enabled (`useFocusable.tsx:115`), and `tabindex="-1"` when disabled or excluded. It never adds these to an anchor that has an `href`: the native default is already focusable and already has the link role, so the source's explicit `tabIndex` is redundant there. Enter activates it (decision 9). Space never activates it. *Built.*
5. **Space.** Only Enter is a press on a link (`usePress.ts:1057`). Keel's press service accepts every key, so the controller passes `accepts` (D-063) to drop `' '` and `Spacebar` keydown and keyup events. Space then keeps the browser's own meaning, which for an anchor is nothing (LINK-001). *Built.*
6. **Current.** Read from the host's `aria-current` attribute. The controller never writes it. It projects the `current` token when the attribute is present and not `"false"`. The source's rule is `!!props['aria-current']` (`Link.tsx:113`, `:134`). **Difference**: the source treats the string `"false"` as current, because a non-empty string is truthy. React's boolean `false` renders the attribute `"false"` and is not current in the source either. Keel follows the ARIA meaning. Proposal: keep the source's rule only if an application needs it. *Built.*
7. **Focus policies.** `autoFocus` focuses the link once per element, at attachment (`useFocusable.tsx:105–112`), and never while disabled. `excludeFromTabOrder` writes `tabindex="-1"` (`useFocusable.tsx:115`). `preventFocusOnPress` prevents the mousedown default (press service). *Built.*
8. **Projections.** The `pressed` token (from the press `change` phase, `Link.tsx:132`), plus the `disabled` and `current` tokens in `data-ui-state`. Hover and focus are not projected. The source's `data-hovered`, `data-focused` and `data-focus-visible` correspond to the CSS pseudo-classes `:hover`, `:focus` and `:focus-visible`, which Keel styles natively (K-01). **Difference**: no `data-hovered`, `data-focused` or `data-focus-visible`. *Built.*
9. **Activation.** An enabled click or Enter on an anchor with a destination is the native click (D-006). A link without a destination gets a synthetic `click()` from its own `keydown` for Enter, so the press service sees a keyboard activation. **Difference**: Keel activates on keydown (as the native click does), while the source fires `onPress` on keyup (`usePress.ts:277`). This follows D-006's recorded difference for native activation. *Built.*
10. **Events.** `ui-action` (an existing registered name, non-cancelable) fires on each permitted activation, with `{id, pointerType, originalEvent}`. It fires for a modified click too, because the source's `onPress` does (`usePress.ts:463`). Navigation does not depend on it. `ui-press` carries the press phases. Revision 2 registers one name, `ui-navigate-request` (decision 11). No other name is added. *Built.*
11. **Client navigation request (revision 2, D-071).** The source's `RouterProvider`, `routerOptions` and `useLinkProps` (`openLink.tsx:189–202`) are not reproduced, because the package has no router dependency. Keel instead raises the cancelable registered event `ui-navigate-request` for an enabled activation (decision 9) that the source would hand to a router. The conditions are the source's `shouldClientNavigate` (`openLink.tsx:92–104`): the anchor has an `href` attribute (`hasDestination`); the `target` attribute is absent or `_self` (`:96`, read with `getAttribute` as `:93` explains); the link's origin equals `location.origin` (`:97`); there is no `download` attribute (`:98`); and the click has no Meta, Control, Alt or Shift key (`:99–102`). Two more conditions come from `handleLinkClick` (`openLink.tsx:211–219`): the click is not already prevented (`:216`), and `href` is not empty (`:218`). Keel reads the attribute where the source reads the prop, so an empty `href=""` raises no request, though it still navigates natively. The detail is `{href, target, reason, originalEvent}`. `href` is the attribute as written, which is the string the source would pass to `navigate`. `target` is the attribute value or null. `reason` is `'press'`, the only cause. If a listener cancels, the controller calls `preventDefault()` on the click during its dispatch, so the browser does not navigate and the host does (in a Keel app, by dispatching a router action). If nothing cancels, the anchor navigates natively. Decision 1 still holds: the native navigation is the default, and the request is an extra hook, not a router. Direct attachment (`attachLink`) takes the same detail as the option `onNavigateRequest(detail)`, where returning `false` cancels. The element maps that option to the DOM event, which is the split `onAction` and `ui-action` already use. The event bubbles and is composed, as every registered event is. *Built.*
12. **Hover events** (`onHoverStart`, `onHoverChange`, `onHoverEnd`) are not dispatched, for the same reason as decision 8. *Built: the absence is the decision.*
13. **Ownership of the writes.** The controller writes only `aria-disabled`, `tabindex`, `role` (decision 4) and the tokens in `data-ui-state`. Each is restored on destroy only when it is unchanged since the controller's last write (`life.attr`, `life.restoreAttrs`, `projectTokens`). *Built.*
14. **Observation.** The controller observes its own part with a `MutationObserver` on `href` and `aria-current` only. Its own writes never match that filter, so there is no feedback loop. The element also reattaches when the part is replaced (structure change), as the button element does. *Built.*
15. **Clean disconnect.** A disconnect or destroy ends an active press through the press service (`DESTROY` → `endPress`). The controller sets `open = false` before it destroys the press, so the host receives no `end` or `change` phase for that press. The host is already disposing of the link, and the button family behaves the same way. *Built.*

## 4. API mapping

| Source member | Keel | Attribute, event or token |
| --- | --- | --- |
| `href`, `target`, `rel`, `download`, `hrefLang`, `ping`, `referrerPolicy` | native | the anchor's own attributes |
| `isDisabled` | `disabled` option | `disabled` attribute on `ui-link`; `aria-disabled="true"`; token `disabled` |
| `aria-current` | native, observed | `aria-current` on the part; token `current` |
| `elementType` | native (the host chooses `<a>` or an element) | — |
| `autoFocus` | `autoFocus` option (element: attribute `auto-focus`) | once per element |
| `excludeFromTabOrder` | `excludeFromTabOrder` option | `tabindex="-1"` |
| `preventFocusOnPress` | `preventFocusOnPress` option | mousedown default prevented |
| `onPress`, `onPressStart`, `onPressEnd`, `onPressUp`, `onPressChange` | `onPressPhase` option (element: `ui-press`) | `phase`, `pointerType`, `pressed` |
| `onClick`, activation | `onAction` option (element: `ui-action`) | `{id, pointerType, originalEvent}` |
| `handleLinkClick`, client `navigate` (through `RouterProvider`) | `onNavigateRequest` option (element: `ui-navigate-request`); cancelling prevents native navigation (decision 11) | `{href, target, reason, originalEvent}` |
| `routerOptions`, `RouterProvider`, `useHref`, `useLinkProps` | not reproduced (decision 11); the host's router is reached through the request | — |
| `onHoverStart`, `onHoverChange`, `onHoverEnd` | not dispatched (decision 12) | `:hover` in CSS |
| `isPressed` (render prop), `data-pressed` | token | `pressed` |
| `isCurrent`, `data-current` | token | `current` |
| `isFocused`, `isFocusVisible`, `data-focused`, `data-focus-visible` | native | `:focus`, `:focus-visible` |
| `isHovered`, `data-hovered` | native | `:hover` |
| `className`, `style`, `children` render functions | native | host markup |
| `id`, `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`, `slot` | native | host markup |

Inherited DOM members (`DOMProps`, `GlobalDOMAttributes`, `filterDOMProps`) pass through as native attributes. Nothing in `dom` or `filterDOMProps` is replaced.

## 5. State machine

Flat owner `link` (one per attachment). States `attaching`, `ready`, `stopped`.

| From | Event | Guard | To | Effects and projection |
| --- | --- | --- | --- | --- |
| attaching | INIT | — | ready | focusInitial (when autoFocus and enabled); commit writes ownership |
| ready | UPDATE(options) | complete snapshot | ready | syncPress; commit |
| ready | REFRESH | — | ready | observe `href` and `aria-current` |
| ready | OBSERVED(destination, current) | changed | ready | commit (role, tabindex, token) |
| ready | OBSERVED | unchanged | ready (ignored) | none |
| ready | PHASE(detail) | — | ready | notifyPhase; `pressed` token on change |
| ready | ACTIVATE(detail) | enabled | ready | notifyAction (`ui-action`), then requestNavigation: raises `ui-navigate-request` (or calls `onNavigateRequest`) when decision 11 holds; a cancel calls `preventDefault` on the click |
| ready | ACTIVATE | disabled | ready (rejected) | none (the press service has already suppressed the click) |
| ready | FOCUS(options) | enabled | ready | focus |
| ready | FOCUS | disabled | ready (ignored) | none |
| any | DESTROY | — | stopped | release: press destroyed, lifetime destroyed |
| stopped | any | — | stopped (ignored) | none |

Element lifecycle (`src/elements/base.ts`, unchanged): `detached → waiting → attaching → ready`, with `failed` on invalid structure. Disconnect runs DESTROY on the attachment, so a reconnect is a fresh attachment with a fresh owner. Autofocus happens only on the first attachment of an element (`#attachedOnce`).

## 6. Ownership

| Node | Attribute or style | When written | Restored on destroy |
| --- | --- | --- | --- |
| link part | `aria-disabled="true"` | disabled | yes, if unchanged since last write |
| link part | `tabindex` `-1` or `0` | disabled, excluded, or no destination | yes, if unchanged |
| link part | `role="link"` | no destination and no other host role | yes, if unchanged |
| link part | `data-ui-state` tokens `disabled`, `pressed`, `current` | projection | yes, merged token set |
| link part (direct) or `ui-link` host | `data-ui-root="link"` | lifetime | removed |
| `ui-link` host | `data-ui-ready` | element base | removed or restored |

No style is written. No `href`, `target` or other navigation attribute is written.

## 7. Acceptance matrix

Each row is a requirement and the behaviour its cases prove. Element and direct modes run every row unless marked element-only. Each spec title starts with its requirement ID. Parameterised variants are named inside the row.

| Row | Requirement | Cases | Behaviour that could break |
| --- | --- | --- | --- |
| LINK-001 | Click and Enter preserve href navigation and one activation; Space keeps native meaning; a plain click raises one navigation request, and cancelling it keeps the page | click; Enter; Space; click raises one request; cancelled request prevents navigation | double activation; Space activating; pressed token on Space; request missing or duplicated; cancel ignored |
| LINK-002 | Modified, new-tab, download, cross-origin and context-menu uses keep native meanings and raise no navigation request | Shift, Alt, Control, Meta; target `_blank` same-page; target `_blank` external; download; right-click; cross-origin href | controller prevents the native default; the press consumes a modified click; a request raised for a link the browser must handle itself |
| LINK-003 | Disabled links suppress mouse, keyboard and middle-click activation without changing href, and raise no navigation request | mouse; Enter; middle-click; Tab order; re-enable; click and Enter raise no request | activation leaks; href or current route mutated; tab stop kept; request leaks |
| LINK-004 | A link in a selectable row keeps modified activation; the row receives the click | row with ordinary and Control click | press stops propagation; modifier lost |
| LINK-005 | A host route change moves the current token without focus or navigation | set `page`, then `false`; remove | token stale; focus moved; navigation |
| LINK-006 | An href-less link exposes role and activation; inert siblings are untouched | span and anchor without href (role, tab stop, name); activation; plain sibling; disabled | inert element made navigable; Space activates; activation without role |
| LINK-007 | Full markup gives name, relation and readiness; options set before upgrade apply | innerHTML markup (both modes); pre-upgrade options (element only) | readiness missing; property lost on upgrade |
| LINK-008 | A replaced snapshot drops omitted fields; one click is one notification; a replaced anchor reattaches | snapshot replacement; one click; replacement | stale ownership; duplicate notifications; stale listeners on the removed node |
| LINK-009 | Not applicable: no value channel | updates and clicks emit no value events | a value event introduced without a contract |
| LINK-010 | Disconnect ends an active press; reconnect gives one activation | disconnect during press, reconnect | press leaks; double activation after reconnect |
| LINK-011 | Two instances keep separate state; destroy restores only owned attributes | two links; destroy with a later host write | shared state; restoring a host value |
| LINK-012 | Scenes replayed in two orders return to the released baseline after each replacement | plain, disabled, href-less, twice in both orders | leak across replacements |

Each engine runs 75 cases: 12 requirements, with the element and direct modes counted separately (LINK-007 pre-upgrade is element-only). Revision 2 adds 14: two under LINK-001, four under LINK-002 and one under LINK-003, each in both modes. The per-requirement counts are LINK-001 10, LINK-002 18, LINK-003 12, LINK-004 2, LINK-005 4, LINK-006 12, LINK-007 3, LINK-008 4, LINK-009 2, LINK-010 2, LINK-011 4, LINK-012 2 (total 75), as `playwright test --list` reports them.

## 8. Source differences and evidence gaps

Recorded differences: decisions 2, 3, 4, 5, 6, 8, 9, 11, 12. The orchestrator must record each as a compatibility difference. Revision 2 adds one more inside decision 11: an empty `href=""` raises no request (the source's `handleLinkClick` requires a truthy `href` prop, and this link has none to test), and the request exists whether or not a router is present, which the source has no equivalent for.

Evidence gaps:

- **Copy link** is a browser context-menu item. Its effect is not observable in headless browsers, so LINK-002 proves only that the context menu is not prevented.
- **Assistive technology.** No screen reader or accessibility-tree assertion beyond Playwright's role query. The name and role are proven by that query, not by an AT run.
- **Router integration** (decision 11) is proved only at the boundary. LINK-001 shows the request is raised once and that cancelling it keeps the page at its href. No router consumes the request inside this package, and no test here runs one. A host's navigation is the host's to prove.
- **Hover** is native CSS and has no case in this family.
- **Engine behaviour, measured in this pass** (see the report):
  - Chromium on Linux dispatches no `click` for a Control-click on a link, although the press service sees the Control press. LINK-002 therefore counts the clicks that arrive and requires one action per click, rather than one per modifier. Shift, Alt and Meta do produce clicks.
  - WebKit navigates a same-document fragment link in place for a modified click, instead of opening a new tab. This is the browser's native behaviour and the controller does not prevent it. LINK-002 expects the in-place navigation in WebKit only.
  - Firefox matched the expectations without engine-specific branches.
  - Harness note: a modified click that opens a new window moves keyboard focus, so the harness misses the modifier's key-up. The test closes new pages and calls `bringToFront()` before releasing the modifier.

## Orchestrator review (revision 1)

- Accepted as recorded differences: disabled anchors keep `href` and take `tabindex="-1"` (the source renders a span without a destination when disabled); middle-click cancelled while disabled; Enter activates on keydown (D-006); `aria-current="false"` is not current (the accessibility tree exposes it as not current, so the token follows ARIA rather than the source's truthy-string check); no hover or focus data attributes; `href=""` stays a native link; a disconnect ends a press silently, as button does.
- Router integration is decided as D-071 (`ui-navigate-request`), to be built as link revision 2 before breadcrumbs and navigation-tree are dispatched.

## Revision 2 (decision 11, D-071)

- Built: the link raises the cancelable `ui-navigate-request` for an enabled activation that the source would hand to a router. Cancelling prevents the native navigation. The event is registered in `src/internal/events.ts`. That is the one shared-file change, approved for this entry only.
- Changed files: `src/behaviours/link/index.ts` (the `onNavigateRequest` option, the `navigationRequest` port and the `requestNavigation` effect), `src/elements/link.ts` (the option mapped to the event), `src/internal/events.ts` (the registry entry), `tests/browser/link.spec.js` (14 new cases), `docs/components/link.md` and this contract.
- Evidence: `npm run check:registration` exits 0 after the registry change. The link spec passes 75 of 75 in Chromium, Firefox and WebKit. A deliberate break (cancellation removed from the behaviour) turns both cancel cases red, so the cancel assertions can fail.
- Not changed: no `href`, `target`, `rel` or `download` is written; no router dependency; no state token; no other registered name.

## Orchestrator review (revision 2)

- D-071 built as specified. Accepted: the `onNavigateRequest` option for direct attachment (returning false cancels), following the request-option pattern of the other families; an empty `href` raises no request (handleLinkClick's truthy-href check, openLink.tsx 211-219).
