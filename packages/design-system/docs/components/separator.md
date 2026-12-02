# Separator

A separator is a divider between two groups of content, such as two groups of menu items, two sections of a toolbar, or two parts of an article. It is not focusable and it has no behaviour of its own. It exists so that assistive technology can announce the boundary between groups.

Keel does not register a custom element for it. A horizontal separator is a plain `<hr>`, which browsers already expose as a separator. A vertical separator is a `<div>` with `role="separator"` and `aria-orientation="vertical"`, because an `<hr>` can only be horizontal. The contract is in `docs/implementation/contracts/separator.md`.

## Writing one by hand

```html
<hr>
<hr aria-label="End of introduction">
<div role="separator" aria-orientation="vertical"></div>
<hr role="none">
```

The first line is the default horizontal separator. The second names it, which makes the name appear in the accessibility tree. The third is a vertical separator inside a toolbar, and the fourth is a decorative separator that assistive technology skips.

## Writing one from script

`separatorMarkup` returns the element name and the attributes for a separator, so one place decides the markup:

```js
import { separatorMarkup } from '/build/behaviours/separator.js';

const { element, attributes } = separatorMarkup({ orientation: 'vertical' });
const node = document.createElement(element);
for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
```

The function returns `{ element: 'div', attributes: { role: 'separator', 'aria-orientation': 'vertical' } }` for that call. It does not create or place the element, and it writes no style, so the host controls the layout and the appearance.

## Options

| Option | Values | Default | Effect |
| --- | --- | --- | --- |
| `orientation` | `'horizontal'`, `'vertical'` | `'horizontal'` | A vertical separator is a `div` with `aria-orientation="vertical"`. |
| `elementType` | `'hr'`, `'div'` | `'hr'` | The element to create. A vertical `hr` becomes a `div`, because an `hr` cannot be vertical. |
| `decorative` | `true`, `false` | `false` | Writes `role="none"`, which removes the separator from the accessibility tree. |
| `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-details` | strings | none | Labelling, passed through unchanged. Not allowed with `decorative`. |

An unknown `elementType` throws a `TypeError`. A `decorative` separator with a labelling prop also throws, because a name cannot be given to a role that is removed from the tree.

## Lists

An `<hr>` directly inside a `<ul>` is not valid HTML, and the browser moves it out of the list. Inside a list, write the separator as a list item with the role:

```html
<ul aria-label="Steps">
  <li>Open the file</li>
  <li role="separator"></li>
  <li>Save the file</li>
</ul>
```

`separatorMarkup` does not produce list items. The list item form is the host's markup.
