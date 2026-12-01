# Breadcrumbs: contract (attempt breadcrumbs-1)

Status: drafted and built by the family worker in one pass, as the assignment requires. Not frozen by the orchestrator. Source pin: `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`. Brief: `docs/component-kit/components/breadcrumbs.md`.

## 1. Identity

- Tag: `ui-breadcrumbs` (`src/elements/breadcrumbs.ts`). Behaviour: `attachBreadcrumbs(root, options)` in `src/behaviours/breadcrumbs/index.ts`. Locale table: `src/behaviours/breadcrumbs/strings.ts`.
- Owned parts: `breadcrumbs` (the `nav` landmark) and `breadcrumb` (each `li`). The content of each crumb is a `link` or `label` part, which the link family or plain text owns.
- Closest integrated family: **link** for press, disabled and navigation behaviour (`src/behaviours/link/index.ts`, its contract revision 2). **grid-list** for keyed items (`data-ui-key`, the `ui-action` detail shape with modifiers, and `reason` mapping; `src/behaviours/grid-list/index.ts` around the `performAction` function). Tag-group is not integrated, so it is not followed.
- Dependencies: `link` (through its public export `attachLink`), plus the shared foundation (`controller`, `machine`, `collection`, `locale`, `state`, `events`). No React, Redux or router package.

## 2. Anatomy

```html
<ui-breadcrumbs>
  <nav data-ui-part="breadcrumbs"><ol>
    <li data-ui-part="breadcrumb" data-ui-key="home"><a href="/" data-ui-part="link">Home</a></li>
    <li data-ui-part="breadcrumb" data-ui-key="settings"><span data-ui-part="label">Settings</span></li>
  </ol></nav>
</ui-breadcrumbs>
```

Plain JavaScript: `attachBreadcrumbs(nav, { disabled: false, onAction(detail) {…}, onNavigateRequest(detail) {…} })`, or the element's `.options` and `disabled` attribute. A static trail needs no element: the `nav` alone, with `data-ui-part="breadcrumbs"`, is enough.

## 3. Decisions

Source references: `Breadcrumbs.tsx` (RAC, `BC`), `useBreadcrumbs.ts` (`UB`), `useBreadcrumbItem.ts` (`UBI`), `useLink.ts` (`UL`), all at the pin. Locale lookup: `@internationalized/string` `LocalizedStringDictionary.ts` (`LSD`).

1. **Landmark.** The `nav` is labelled. Keel does not render an `ol` that carries the label. `UB:30-38` puts `aria-label` on the list, and `BC:77-83` renders that list. The brief requires a labelled `nav` and the source has none, so the brief governs. *Difference: label on `nav`, not on the `ol`.*
2. **Default name.** `aria-label` is written only when the host gives no non-empty `aria-label`, using the table for the locale (`UB:37`, `ariaLabel || strings.format('breadcrumbs')`). The table is `intl/breadcrumbs/*.json` (34 locales), copied unchanged by a generator. The host's `aria-labelledby` does not stop the default, as in `UB`. *Built.*
3. **Locale lookup.** Exact tag; then language and script; then language; then the first table entry starting with the language; then `en-US` (`LSD:106-137`). The table lookup is ported from that order. *Difference: the locale is the nearest `lang` attribute (K19, `src/internal/locale.ts`), not React Aria's `I18nProvider` (`useLocalizedStringFormatter.ts:59`).* A tag such as `zh-HK` therefore resolves to `zh-CN`, which is the source's own result.
4. **Current crumb.** The last crumb is current (`BC:142`, `node.nextKey == null`). It alone carries `aria-current="page"` (`BC:145`, `UBI:78` default `'page'`). Keel writes the value on the crumb's content part (the anchor or the text). Non-last crumbs carry no `aria-current`; a host value on one is removed and restored on destroy. *Keel policy from the brief, consistent with the source, which never renders aria-current on a non-current crumb.*
5. **Current is not a navigation target.** The source disables the current crumb's link (`BC:146`, `isDisabled || isCurrent`). Keel's link is disabled with `disabled: true` through `attachLink`. The anchor keeps its `href` and gets `aria-disabled="true"` and `tabindex="-1"`, as link decision 3 records. *Difference: RAC renders a `span` with no `href` (`Link.tsx:102`); Keel keeps the anchor and blocks it (link decision 3).* A current crumb that is text has no link at all.
6. **Group disabled.** `isDisabled` on the trail disables every crumb (`BC:54`, context at `BC:143`). Keel: option `disabled`, or the `disabled` attribute on `ui-breadcrumbs`. Each linked crumb gets `disabled` on its link.
7. **Item disabled (brief-governed).** RAC has no per-crumb disabled prop (`BreadcrumbProps`, `BC:108-125`). The brief requires disabled items, so Keel reads a host-marked crumb as disabled: native `disabled`, `aria-disabled="true"` or `data-ui-disabled` on the `li`, through `collection.ts` `itemDisabled`. *Recorded as a brief-governed addition.*
8. **Activation.** The link's activation (`UL` `onPress`, `BC:147`) becomes the trail's keyed `ui-action`, dispatched on the crumb `li` with the collection detail (D-046): `{key, reason, element, href, shiftKey, ctrlKey, metaKey, altKey, originalEvent}`. `reason` is the pointer kind with `mouse` mapped to `pointer`, as grid-list does (`grid-list/index.ts`, `reasonOf`). `href` is the anchor's attribute, or null for text. The source's `onAction(key)` (`BC:56`) gives only the key. *Difference: detail is the collection shape.* Activation fires for modified clicks, as the source's `onPress` does (`UL`; link contract decision 10). Activation of a disabled or current crumb does not fire.
9. **Navigation.** Enabled anchors navigate natively (link decision 1). The trail adds no navigation of its own. Each activation that the link would hand to a router raises `ui-navigate-request` (D-071) on the crumb, with the link's detail plus `key` and `element`. Cancelling it prevents the native navigation. *Inherited from link revision 2.*
10. **Presses.** Press phases from the link are not forwarded. The brief does not ask for them, and the source's `Breadcrumb` does not expose them. *Not a difference: an omission the brief does not require.*
11. **Projections.** The crumb `li` gets the `current` token when it is last, and the `disabled` token when the group is disabled, the crumb is disabled, or it is current (`BC:165-166` `data-disabled`/`data-current`). Keel uses tokens, not `data-*` attributes (conventions §7). *Difference: tokens, not attributes.* The `nav` gets no state token.
12. **Dynamic trails.** The controller observes its `nav` (child list, subtree, and the attributes `aria-current`, `aria-disabled`, `data-ui-disabled`, `disabled`, `data-ui-key`, `data-ui-part`, `href`). Each change is a REFRESH, which rescans the trail. An unchanged trail is ignored. Link handles are kept per anchor, so a retained anchor keeps its handle and a removed anchor's handle is destroyed. Focus is never moved.
13. **Keys.** Identity is `data-ui-key`, read by `scanCollection` (`collection.ts:50-74`). Duplicate or missing keys throw `CollectionError`. Direct attachment throws; the element reports the error and stays unready. The message names the root: `nav has duplicate data-ui-key "home"` (the shared scanner uses `localName`).
14. **Separators.** The controller writes no separator. A host separator is a child of the crumb marked `aria-hidden="true"`. The source renders no separators (`BC:93-171`). *Host markup, not a difference.*
15. **Empty trail.** An empty trail is a named `nav` with no crumb and no current item (`BC:74-89` renders an empty list). *Built.*
16. **Link composition.** Each linked crumb is attached with `attachLink(anchor, options)` from the link family's public export. The controller passes its own `onAction` and `onNavigateRequest`, not the element's. The link's `ui-action` is therefore not dispatched, so a crumb's activation is reported once, in the trail's shape. *Built.*

## 4. API mapping

| Source member | Keel | Attribute, event or token |
| --- | --- | --- |
| `Breadcrumbs.isDisabled` (`BC:54`) | `disabled` option (element: `disabled`) | `disabled` token on each crumb; link disabled |
| `Breadcrumbs.onAction(key)` (`BC:56`) | `onAction(detail)` option (element: `ui-action` on the crumb) | `{key, reason, element, href, shift/ctrl/meta/altKey, originalEvent}` |
| `Breadcrumb.id` (`BC:124`) | `data-ui-key` | identity |
| `Breadcrumb` `isCurrent` / `data-current` (`BC:142,166`) | last crumb | `current` token; `aria-current="page"` on the content |
| `Breadcrumb` `isDisabled` / `data-disabled` (`BC:146,165`) | crumb disabled or current | `disabled` token |
| `Breadcrumb` `aria-current` (`BC:145`) | written on the content part | `aria-current` |
| `Breadcrumb` `className`, `style`, `render`, `children` | native | host markup |
| `useBreadcrumbs.navProps` `aria-label` (`UB:37`) | default on the `nav` | `aria-label` |
| `Link` (link family) | `attachLink` per linked crumb | `aria-disabled`, `tabindex`, `data-ui-state` |
| `onNavigateRequest` (link decision 11, D-071) | `onNavigateRequest(detail)` (element: `ui-navigate-request` on the crumb) | `{href, target, reason, originalEvent, key, element}` |
| `ui-press` (link) | not forwarded | — |
| `RenderProps`, `ClassNameOrFunction`, `StyleOrFunction`, `SlotProps` | native | host markup |
| `id`, `aria-labelledby`, `aria-describedby`, global DOM attributes | native | host markup |

## 5. State machine

Flat owner `breadcrumbs` (one per attachment). States `attaching`, `ready`, `stopped`.

| From | Event | Guard | To | Effects and projection |
| --- | --- | --- | --- | --- |
| attaching | INIT | — | ready | reconcile (link handles); commit projects the trail |
| ready | UPDATE(options) | complete snapshot | ready | reconcile; commit projects disabled tokens |
| ready | REFRESH | — | ready | scan the DOM, then OBSERVED |
| ready | OBSERVED(trail) | trail changed | ready | commit; reconcile |
| ready | OBSERVED(trail) | unchanged | ready (ignored) | none |
| ready | ACTIVATE(key, pointer, event) | key known, crumb enabled, not current, group enabled | ready | notifyAction (`ui-action` on the crumb) |
| ready | ACTIVATE | unknown key, disabled, or current | ready (rejected) | none |
| any | DESTROY | — | stopped | release: destroy link handles, stop owner, destroy lifetime |
| stopped | DESTROY | — | stopped (ignored) | none |

Every linked crumb is a separate `link` owner. It reports activation back through ACTIVATE and asks for navigation through its callback. Element lifecycle: `detached → waiting → attaching → ready`, with `failed` on invalid structure (base).

## 6. Ownership

| Node | Attribute or token | Written when | Restored on destroy |
| --- | --- | --- | --- |
| `nav` | `aria-label` (default only) | attach, when no host label | yes, if unchanged |
| `nav` | `data-ui-root="breadcrumbs"` | attach (lifetime) | removed |
| content of the last crumb | `aria-current="page"` | commit | yes, if unchanged |
| content of other crumbs | `aria-current` removed | commit | host value restored, if unchanged |
| crumb `li` | `data-ui-state` tokens `current`, `disabled` | commit | merged token set restored |
| linked anchor | owned by `attachLink` (`aria-disabled`, `tabindex`, `role`, tokens) | link handle | link restores its own |
| `ui-breadcrumbs` host | `data-ui-ready`, `data-ui-root` | element base and lifetime | removed |

No style is written. No `href`, `target` or `download` is written. No ID is generated: identity is the key.

## 7. Acceptance matrix

Each case title starts with its requirement ID. Element and direct modes run every row unless the row says otherwise. The spec file runs the same 51 cases in each engine.

| Row | Requirement | Cases (per engine) | Behaviour that could break |
| --- | --- | --- | --- |
| BREADCRUMBS-001 | Naming and current semantics | 11: single crumb (2), several crumbs (2), empty trail (2), all 34 pinned locales (element, 1), language and English fallback (2), host label (2) | wrong default name or locale; current on the wrong crumb; a single crumb not current |
| BREADCRUMBS-002 | A change of the last item moves current | 6: append moves current and frees the former (2), former activates and new current does not (2), removal promotes the previous (2) | stale current; former crumb still disabled |
| BREADCRUMBS-003 | Enabled crumbs keep native navigation | 12: Enter (2), mouse (2), middle click (2), Shift/Alt/Control/Meta (2, one loop per modifier), target `_blank` (2), cancelled request keeps the action and stops navigation (2) | activation stolen from the browser; a request for a modified or new-window click; cancel ignored |
| BREADCRUMBS-004 | Disabled group and crumbs refuse activation and focus | 8: disabled group mouse (2), Enter and tab order (2), disabled crumb beside enabled (2), re-enable (2) | activation leaks; focus moved by a press; tab stop kept |
| BREADCRUMBS-005 | Separators do not enter names | 4: separator not in the link name (2), one listitem per crumb (2) | separator text in the name; separator counted as an item |
| BREADCRUMBS-006 | Route updates keep identity, focus and one activation | 6: element and focus kept through updates (2), one activation after updates (2), duplicate key (2: element reports and stays unready; direct throws) | crumb replaced on update; focus lost; duplicate handles |
| BREADCRUMBS-007 | Replays return to the released baseline | 4: forward and reverse replay, each in both modes | state carried between scenes; leaked handles |

Total: **51 cases per engine** (11 + 6 + 12 + 8 + 4 + 6 + 4). The modifier and locale cases are loops inside one case, not separate hand-written rows.

## 8. Source differences and evidence gaps

Recorded differences (for the orchestrator): decisions 1, 2, 3, 5, 7, 8, 11.

Engine facts measured in this pass:

- **WebKit** navigates a same-page fragment link in place for a middle click or a modified click, when no new window opens. Chromium and Firefox open a new page for these clicks. The spec expects the engine's own result: the fragment stays only in WebKit when no page opened. This matches link LINK-002 and is not a Keel behaviour.
- **WebKit Shift-click** timing: the outcome (new page or in-place navigation) is decided by the browser within the 2 s window. The case reads the outcome, then polls the hash, rather than assuming one.
- **Chromium on Linux** dispatches no `click` for a Control-click on a link (link evidence). The modifier case therefore asserts that the number of actions equals the number of clicks that arrived, not a fixed count. It does not prove that Control reaches the action path in Chromium.
- No case is skipped, quarantined or deferred. The three engines pass 51 of 51 (see the report).

Evidence gaps:

- **Accessible names** are checked with Playwright's role query, not with an assistive technology. The separator case does not test CSS `::before` separators, which some engines include in a name; the contract requires host separators to be `aria-hidden`.
- **Invalid trails after attachment.** A host that renders duplicate keys after attaching makes the REFRESH scan throw inside the MutationObserver callback. The controller then keeps the last good trail, but that error surfaces as an uncaught error. This is not tested.
- **Overflow** (collapsing crumbs into a menu) is not implemented. The audit gives it a separate owner.
- **Host re-rendering** a crumb's node (`innerHTML` of the whole trail) loses focus with the old node. That is the host's act; the controller never moves focus. Only in-place updates are tested for focus.
- **Locale tags** beyond the table are checked only for the fallback rules. The `zh-HK` result (`zh-CN`) is the source's own result, not verified against a human reader.
- **Not run in this pass:** `check:registration`, `check:suite` and the root `npm run check`. The brief excludes the root check; the package exports entries (`package.json`) and `src/index.ts` are the orchestrator's.

## Orchestrator review (revision 1)

- Accepted: the label on the `nav` (brief governs; source puts it on the `ol`), the 34 ported locales with the nearest `lang` (K19), host-marked disabled crumbs (brief-governed), `aria-current` only on the last crumb, the activation detail (D-046 vocabulary), the part names from the assignment, and the duplicate-key message from the shared scanner. Navigation is D-071 through the composed links.
