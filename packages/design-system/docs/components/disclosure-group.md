# DisclosureGroup

A disclosure group coordinates several disclosures (an accordion) under one set of expanded keys. It decides which children are open, in single mode (opening one closes the others) or multiple mode, with the set either owned by the group or owned by you. It adds no markup of its own and no keyboard handling: each child is an ordinary `ui-disclosure` with its own trigger and panel, and Tab and Enter work exactly as they do for a lone disclosure.

Everything below is exercised by `tests/browser/disclosure-group.spec.js` in Chromium, Firefox and WebKit. The binding specification is `docs/implementation/contracts/disclosure-group.md` (revision 1). The children are the `disclosure` family; read `docs/components/disclosure.md` for their markup.

## Markup

```html
<ui-disclosure-group role="group" aria-label="Frequently asked questions">
  <ui-disclosure data-ui-key="shipping">
    <h3><button type="button" data-ui-part="trigger">Shipping</button></h3>
    <div data-ui-part="panel"><p>We ship within two days.</p></div>
  </ui-disclosure>
  <ui-disclosure data-ui-key="returns">
    <details>
      <summary data-ui-part="trigger">Returns</summary>
      <div data-ui-part="panel"><p>Thirty days.</p></div>
    </details>
  </ui-disclosure>
</ui-disclosure-group>
```

Every child needs a `data-ui-key`, unique within the group. The key is the child's identity and its entry in the expanded set; position never matters, so reordering children cannot hand one child another's expansion. A missing, empty or duplicate key is invalid: the element reports an error, stays `data-ui-ready="false"` and recovers as soon as the markup is fixed. `role` and the label are yours; the group writes neither.

Import both modules. The group does not register `ui-disclosure` for you:

```js
import '@keel/design-system/elements/disclosure';
import '@keel/design-system/elements/disclosure-group';
```

## Options

Set options as one complete snapshot on `group.options`. An omitted field goes back to its default.

| Option | Attribute | Meaning |
| --- | --- | --- |
| `expandedKeys` | none | Controlled set. Defined at first attachment means you own the set (see below). Any iterable of non-empty strings. |
| `defaultExpandedKeys` | none | Initial set when uncontrolled. Applied once per attachment. |
| `allowsMultipleExpanded` | `allows-multiple-expanded` | Several children may be open. Default `false`: opening a child closes the others, and the last open child may close, so none open is a valid state. |
| `disabled` | `disabled` | Blocks every child and the group's commands. Does not close an open child. Composes with a child's own `disabled`. |

Sets are never attributes. Children's own `default-expanded`, `<details open>` and `options.expanded` are ignored inside a group: the group's set decides. A key in the set with no mounted child is kept (the set is never inferred from what is mounted), so removing a child and inserting it again restores its expansion.

## Uncontrolled and controlled

Uncontrolled: the group owns the set. A press asks (`ui-expanded-request`, cancelable), and unless you cancel it the group commits, updates every child in one pass, and later emits `ui-expanded-change`.

```js
group.options = { defaultExpandedKeys: ['shipping'] };
group.addEventListener('ui-expanded-change', (event) => {
  if (event.target !== group) return;          // an inner group's events bubble through
  console.log(event.detail.value);             // the complete committed set, e.g. ['returns']
});
```

Controlled: you own the set. A press only asks; nothing changes until you assign the accepted set. Doing nothing refuses the request, and a refusal never opens or closes anything optimistically.

```js
group.options = { expandedKeys: ['shipping'] };
group.addEventListener('ui-expanded-request', (event) => {
  if (event.target !== group) return;
  if (allowed(event.detail)) group.options = { ...group.options, expandedKeys: event.detail.value };
});
```

Control mode is fixed for an attachment: assigning `expandedKeys` to an uncontrolled group, or removing it from a controlled one, throws from the `.options` setter and changes nothing.

## Events

Both events come from the group element, bubble and are composed.

| Event | Detail | Notes |
| --- | --- | --- |
| `ui-expanded-request` | `{value, key, reason, originalEvent?}` | Cancelable. `value` is the complete set that would result, as an array: mounted keys in document order, then keys with no mounted child. `key` is the child that asked, or `null`. `reason` is `trigger`, `command`, `find` (browser find or fragment reveal), `native` (a native `<details>` opened by something else) or `normalize` (see below). One per eligible action, whatever you then decide. |
| `ui-expanded-change` | `{value, key, reason}` | Not cancelable. Only after an accepted uncontrolled commit, delivered in the next task so every child already shows the new state. Never from `update()`, attach, reconnect or a controlled change. |

A child's own boolean `ui-expanded-request` is consumed by the group and never leaves it, so a listener above the group only ever sees key-set requests. Inside a group, filter on `event.target === group` so a nested group's events are not mistaken for yours. A nested disclosure that is not in any group keeps its own boolean protocol.

Single mode normalisation. If a supplied set has more than one key while `allowsMultipleExpanded` is false, the group keeps the first key in document order (keys with no mounted child come after mounted ones). Uncontrolled, it commits that set and emits `ui-expanded-change` with reason `normalize`. Controlled, it keeps your set until you answer and emits `ui-expanded-request` with the trimmed set and reason `normalize`.

## Commands and readouts

| Member | Meaning |
| --- | --- |
| `toggleKey(key)` | Request that `key` flips (single mode replaces). Reason `command`. |
| `setExpandedKeys(keys)` | Request that the set becomes `keys` (`key` is `null`). |
| `expandedKeys` | The committed set, a fresh `Set` copy on each read. |
| `refresh()` | Reconcile now instead of in the next microtask. |

Commands are requests like any other: a controlled group only asks, a disabled group (or a disabled child, for `toggleKey`) rejects them, and a command that would not change the set sends nothing. A non-string key or a non-iterable throws `TypeError`.

## Dynamic children

Add, remove and reorder children with ordinary DOM operations; the group follows in the next microtask. A new child takes the expansion of its key at once. If the child holding focus is removed or moved, the group restores focus once: to the same element after a move, otherwise to the trigger of the following child, then the preceding one. It never moves focus in any other situation. A key that becomes missing or duplicate after attach is reported once and the last valid state is kept; the group stays ready.

## Direct attachment

```js
import { attachDisclosureGroup } from '@keel/design-system/behaviours/disclosure-group';

const handle = attachDisclosureGroup(root, {
  allowsMultipleExpanded: true,
  onExpandedRequest: (request) => request.key !== 'locked', // false cancels (uncontrolled only)
  onExpandedChange: (change) => console.log(change.value),
});
handle.toggleKey('returns');
handle.update({ allowsMultipleExpanded: false });
handle.refresh();   // direct attachment observes nothing: call it after DOM changes
handle.destroy();   // idempotent
```

The root must be connected and may be any element. The module imports no element, so it is safe without a DOM.

## How the group controls a child

The group uses only the child's public interface: `data-ui-key`, `ui-expanded-request`, and the child's `.options`, of which it writes two fields: `expanded` (always) and `disabled: true` (only while the group is disabled; your own `disabled` is restored afterwards). Children are therefore controlled by the group, including children that attached before it (a one-way migration the child supports). Assigning a child's `.options` without `expanded` is refused.

Limitation: a controlled child cannot become uncontrolled while it is attached. After a direct `destroy()`, or after a child is moved out to a plain container, it keeps its last expansion and its requests reach you as ordinary child events; a child that is removed from the document and left detached is released completely.

## Projections

| Where | What |
| --- | --- |
| Root `data-ui-ready` | `true` once attached and reconciled, `false` while invalid. |
| Root `data-ui-state` | `disabled` while disabled; `empty` when there is no child. Never `expanded` or `open`: an open child does not make the group open. |
| Each child | Its own `expanded` and `disabled` tokens, `aria-expanded` or `details.open`. |

Use `:has(:focus-visible)` for focus styling. The group writes no style.

## Differences from React Aria

Keys are strings and a missing key is invalid (React Aria generates one). The callback is split into a request and a change. Disabling also blocks commands and platform reveals, though not your own `expandedKeys`. `expandedKeys: null` is invalid rather than uncontrolled. A child's own request and `onExpandedChange` chain do not reach you. Focus continuity on removal is added. The recorded list is in section 10 of the contract.

## Not covered

Real find-in-page (Ctrl+F) is simulated by fragment navigation; touch and pen input, screen-reader announcements and visual animation are not part of the automated evidence.
