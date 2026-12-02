# Separator implementation contract

Status: **proposed by the worker, not frozen.** The orchestrator freezes it. Revision 1, written in Phase A and tested in the same pass.

## 1. Identity

| Item | Value |
| --- | --- |
| Family ID | `separator` |
| Public name | Separator (React Aria Components `Separator`) |
| Owned parts | `Separator` (a plain element, not a registered part) |
| Tag | **none.** The brief says a custom element is unnecessary, and the assignment's `ui-separator` tag is not registered. See decision D1. |
| Behaviour entry | `src/behaviours/separator/index.ts`, export `separatorMarkup(options)` (pure function, no attach) |
| Element entry | none |
| Browser spec | `tests/browser/separator.spec.js`, `scripted: false` |
| Closest integrated family | `group`. Both are static native boundaries with no value, no lifecycle and no `ui-*` events. Group's Form A (plain native markup, no script) is the same shape as this family, and group's rule that `role` is a native attribute rather than an option is the model for how this family treats roles. |
| Dependencies | None. The family imports nothing from `src/internal/*` or `src/elements/base.ts`. |
| Shared capabilities | Brief lists `K01` and `K29`. Neither is used: there is no press (K01) and no state projection (K29), because a separator has no interaction and no state. |
| Pinned source | `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2` |
| Source files read in full | `packages/react-aria-components/src/Separator.tsx` (95 lines); `packages/react-aria/src/separator/useSeparator.ts` (56 lines); `packages/react-aria-components/test/Separator.test.js` (88 lines); `packages/@react-aria/separator/src/index.ts` (re-export only) |
| Source read in part | `packages/react-aria/src/utils/filterDOMProps.ts`: only the `labelable` set (lines 17 to 21) and the `labelable` branch (line 117) were read |

The package index (`@react-aria/separator`) re-exports the hook from `react-aria/useSeparator`. The hook's own file is `packages/react-aria/src/separator/useSeparator.ts` at the pinned commit. The brief does not name it.

## 2. Anatomy

Native markup, with no script, is the component. This is what a host writes.

```html
<!-- A horizontal separator (the default). -->
<hr>

<!-- A vertical separator. An hr cannot be vertical, so it is a div with an ARIA role. -->
<div role="separator" aria-orientation="vertical"></div>

<!-- A decorative separator: removed from the accessibility tree. -->
<hr role="none">
```

Plain JavaScript, if a host wants the markup from one place:

```html
<script type="module">
  import { separatorMarkup } from '/build/behaviours/separator.js';
  const { element, attributes } = separatorMarkup({ orientation: 'vertical' });
  const node = document.createElement(element);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  document.querySelector('#toolbar').append(node);
</script>
```

The function returns the element name and the attributes. It never creates, moves or styles an element, so the host stays responsible for placement and appearance.

## 3. Decisions

Each decision states what Keel does, the source it follows, and any difference.

- **D1. No custom element and no registered tag.** The brief says "a custom element and fabricated state machine are unnecessary" (`docs/component-kit/components/separator.md` line 15), and the audit's ProgressBar, Meter and Separator section says "a custom element is not required" (`docs/component-kit/reference/react-aria-audit.md` lines 926 to 932). The orchestrator's family note asked for the hook and component to be ported with citations, and the assignment lists the tag `ui-separator`. I have ported both, as a pure function (D2), and not registered the tag. **This is the one decision the orchestrator should confirm.** If a tag is wanted, it would be a thin element that calls `separatorMarkup` and writes the attributes, with no state. I did not build it.

- **D2. One pure function, `separatorMarkup(options)`.** It ports the hook (`useSeparator.ts` lines 39 to 55) and the element choice (`Separator.tsx` lines 68 to 80). It returns `{element, attributes}` and writes nothing. It has no attach function, because there is no owner to attach. Source: `useSeparator` and `Separator`. Difference: the source is a React hook and component; Keel has no React API (brief: React APIs are deferred).

- **D3. A vertical `hr` becomes a `div`.** `Separator.tsx` lines 70 to 72 switch the element when `elementType` is `hr` and `orientation` is `vertical`, because an `hr` always has a horizontal orientation. The hook alone cannot do this: with `elementType: 'hr'` it returns no `aria-orientation` (`useSeparator.ts` lines 46 to 55). So the switch is part of the port, and it is the reason the function exists rather than a single attribute table.

- **D4. Role and orientation follow the hook.** `useSeparator.ts` lines 45 to 55: an `hr` gets no `role` and no `aria-orientation`, because it is implicitly a horizontal separator. Any other element gets `role="separator"`. `aria-orientation="vertical"` is written only for a vertical separator, because the ARIA default for separator is horizontal (`useSeparator.ts` lines 39 to 44). A horizontal `div` therefore has `role` and no orientation attribute.

- **D5. Orientation default is horizontal.** The hook documents `@default 'horizontal'` (`useSeparator.ts` line 20). `Separator.tsx` line 68 leaves it `undefined`, and the hook treats only `'vertical'` specially (line 42). Keel keeps that: an omitted orientation, an explicit `'horizontal'`, and any value other than `'vertical'` all produce the same markup. **Proposal, not applied:** reject unknown orientation values with a `TypeError`, because the source accepts a typo silently. The source behaviour stays until the orchestrator decides.

- **D6. `elementType` is `hr` or `div`.** The source passes `elementType` to `dom[Element]` (`Separator.tsx` line 74), so any name that `dom` has works. Keel supports only the two elements that express a separator. Any other value throws a `TypeError`. Difference: the source would fail on an unknown name in React; Keel fails with a clear error.

- **D7. Labelling props pass through.** `filterDOMProps` with `labelable: true` keeps `aria-label`, `aria-labelledby`, `aria-describedby` and `aria-details` (`filterDOMProps.ts` lines 17 to 21, and `useSeparator.ts` line 38). They are written unchanged. `id` and every other attribute are host-owned, not written by the function.

- **D8. Decorative (Keel addition, brief SEPARATOR-003).** A decorative separator gets `role="none"`, which removes it from the accessibility tree. React Aria has no decorative option, so this is a difference in the options, not in the source's behaviour. A decorative separator with any labelling prop throws a `TypeError`, because a name on a role that is removed is contradictory. The `role` value is `none`, not `presentation`, because ARIA 1.2 names `none` as the synonym and the three engines all removed the element (measured, section 7).

- **D9. No class, style or appearance.** `Separator.tsx` line 89 writes the default class `react-aria-Separator`. Keel writes no class, no style and no colour, under the shared no-appearance rule. The host styles the separator.

- **D10. React-only members are deferred.** `render`, `slot`, `style`, `className` and the React DOM and event props (`GlobalDOMAttributes`) belong to React. The host writes them natively. `SeparatorContext` and `SeparatorNode` (the collection node, `Separator.tsx` lines 39 to 57) are React collection internals. A native list uses `<li role="separator">` (see section 7, SEPARATOR-004 (d)).

- **D11. No value, no default name, no localised strings.** Neither `Separator.tsx` nor `useSeparator.ts` writes text, a default accessible name or a localised string. So the orchestrator's number-formatting and localised-string notes do not apply to this family. Its only accessible name is the one a host supplies.

- **D12. Native facts the matrix relies on.** The separator is not focusable (no `tabindex` is written, and `hr` is not a focus target), so Tab skips it. No `ui-*` event exists for a separator, and none is dispatched. The engine difference in Tab order is in section 8.

## 4. API mapping

| Source member | Keel surface | Attribute or event | Notes |
| --- | --- | --- | --- |
| `SeparatorProps.orientation` | option `orientation` (`'horizontal'` or `'vertical'`) | `aria-orientation="vertical"` on a separator element, otherwise none | D4, D5 |
| `SeparatorProps.elementType` | option `elementType` (`'hr'` or `'div'`) | element name returned | D3, D6 |
| `AriaLabelingProps` (`aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details`) | the same four options | same attributes | D7 |
| `DOMProps.id` | native | host-owned | not written |
| `className` (default `react-aria-Separator`) | native `class` | none | D9 |
| `style`, `slot`, `render` | native, or React only | none | D10 |
| `GlobalDOMAttributes` (events, `data-*`) | native | none | D10 |
| (Keel) decorative | option `decorative` (boolean) | `role="none"` | D8 |
| `SeparatorContext`, `SeparatorNode` | none | none | D10 |

Native attributes the host writes directly: `role`, `aria-orientation` and the labelling attributes. Keel never writes an attribute that the host did not ask for, except through the returned `attributes`.

## 5. State machine

There is none. A separator has no interaction, no asynchronous work and no value, so there is no owner and no transition table to implement. The brief's single row describes it.

| Current state or owner | Event | Guard | Next state | Effect and ownership |
| --- | --- | --- | --- | --- |
| native | HOST_RENDER | valid container and orientation | native | Native and ARIA semantics only. No scripted transition owner, no lifecycle and no `data-ui-*` attribute. |

The brief requires that a native-only separator write no readiness, activity or result attribute (`docs/component-kit/components/separator.md` line 46). The matrix checks this (SEPARATOR-002 (c)).

## 6. Ownership

`separatorMarkup` writes nothing to the DOM. It returns an element name and a plain attribute object. The host writes those attributes on the element it creates. Nothing is restored on destroy, because nothing is written by Keel. No styles are written. No listeners, timers, observers or operations exist, so the shared resource check does not apply, and the spec passes `scripted: false` with no entry or tag.

## 7. Acceptance matrix

Every case title starts with its requirement ID and a space. Variants run as a loop of cases, one case per row of the variant table, in the same spec.

| Requirement | Case | Behaviour | Cases |
| --- | --- | --- | ---: |
| SEPARATOR-001 | (a) | Horizontal `hr`: tag HR, no `role` or `aria-orientation`, one separator in the tree | 1 |
| SEPARATOR-001 | (b) | Vertical separator (three element variants: default, `hr`, `div`): a DIV with `role` separator and `aria-orientation` vertical | 3 |
| SEPARATOR-001 | (c) | Horizontal `div`: role separator, no orientation attribute | 1 |
| SEPARATOR-001 | (d) | Omitted orientation renders exactly `<hr>`, the same as an explicit horizontal | 1 |
| SEPARATOR-001 | (e) | `aria-label` on a horizontal `hr` is its accessible name | 1 |
| SEPARATOR-001 | (f) | The four labelling props pass through with no other attribute written | 1 |
| SEPARATOR-002 | (a) | Tab from the first button skips the separator to the second (three variants; WebKit uses Alt+Tab, see section 8) | 3 |
| SEPARATOR-002 | (b) | A pointer press (real `pointerPress`) on the `hr` moves focus out of the button and does not focus the separator; no `tabindex` is written | 1 |
| SEPARATOR-002 | (c) | A pointer press writes no `data-ui*` attribute and dispatches no `ui-*` event | 1 |
| SEPARATOR-002 | (d) | `focus()` on the `hr` does not make it the active element | 1 |
| SEPARATOR-003 | (a) | A decorative separator (three variants) has zero role separators, is still in the DOM, and has `role="none"` | 3 |
| SEPARATOR-003 | (b) | The same horizontal `hr` without `decorative` has one role separator (control) | 1 |
| SEPARATOR-003 | (c) | A decorative separator with `aria-label` throws `TypeError` with the exact message | 1 |
| SEPARATOR-004 | (a) | A separator in `role="menu"` leaves two menu items and one separator | 1 |
| SEPARATOR-004 | (b) | A vertical separator in `role="toolbar"` leaves two buttons, one separator, `aria-orientation` vertical | 1 |
| SEPARATOR-004 | (c) | A horizontal `hr` between paragraphs in an `article` is one separator inside that article | 1 |
| SEPARATOR-004 | (d) | A list with `<li role="separator">` keeps two list items and one separator | 1 |
| SEPARATOR-005 | (a) | The same variant rendered twice on one page gives identical markup | 1 |
| SEPARATOR-005 | (b) | All variants rendered in reverse order match the same variants rendered forwards | 1 |
| SEPARATOR-005 | (c) | After the variant runs and an explicit unmount, the fixture and document contain no separator | 1 |

**Total: 26 cases (8 + 6 + 5 + 4 + 3), in one file.** Per requirement: 001 has 8, 002 has 6, 003 has 5, 004 has 4, 005 has 3. Each case runs once in each of Chromium, Firefox and WebKit, so 78 executions. All 26 passed in each engine on the final file (section 9).

Not every requirement is a finite list. SEPARATOR-005's race coverage is bounded: a separator has no race, because nothing asynchronous runs, so the two-order cases (b) and (c) are the whole of the reordering evidence.

## 8. Source differences and evidence gaps

**Source differences (recorded, not hidden):**

1. Decorative (D8) is a Keel addition. React Aria has no decorative option.
2. The vertical `hr` switch (D3) is part of the port, not the hook.
3. Unknown orientation is accepted and treated as horizontal (D5). A proposal to reject it is recorded, not applied.
4. `elementType` is limited to `hr` and `div` (D6).
5. The default class `react-aria-Separator` is not written (D9).
6. No custom element and no `ui-separator` tag (D1).

**Engine difference:** WebKit on macOS does not put buttons in the Tab order. Safari reaches the next button with Option+Tab, which Playwright writes as `Alt+Tab`. `button.spec.js` already records this (line 228). SEPARATOR-002 (a) uses it in WebKit only, and the assertion is unchanged: the next focusable control after the first button is the second. The first WebKit run failed on the Tab key, not on the separator, which is why the key differs by engine.

**Evidence gaps:**

- No screen reader was used. Playwright's `getByRole` reads the browser's computed role and name. It does not read the orientation value of an `hr`, so the horizontal `hr` orientation is inferred from the native role, not measured in an accessibility tree. The vertical orientation is measured only as the attribute.
- Decorative removal (SEPARATOR-003) is measured through computed roles in the three engines. Whether a screen reader skips a `role="none"` `hr` was not checked.
- Embedding (SEPARATOR-004) checks the separator's role and count inside a menu, a toolbar and an article. It does not test the keyboard behaviour of the menu or toolbar. That belongs to those families.
- A bare `<hr>` directly inside a `<ul>` is not valid HTML, and the parser moves it out. The matrix does not test that markup. Keel's recipe for a list is `<li role="separator">` (SEPARATOR-004 (d)), which the host writes.
- The function is not exercised from React. React APIs are deferred.

## Orchestrator review (revision 1)

- D1 accepted: no custom element and no `ui-separator` tag. The brief (line 15) and the audit (lines 926-932) say a custom element is unnecessary; the port is the pure `separatorMarkup` function (useSeparator.ts 39-55, Separator.tsx 68-80). With no state there is no controller, so no machine is needed.
- Accepted: decorative `role="none"` (Keel addition required by SEPARATOR-003), the vertical `hr` becoming a `div`, unknown orientation treated as horizontal (as the source), `hr` and `div` only, no appearance, and WebKit's Option+Tab to reach buttons (D-043).
