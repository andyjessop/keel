# @keel/ds

CSS-first UI for Keel apps. Native HTML elements are styled by CSS. React components add behaviour only where HTML cannot provide it: menu, combobox, tabs, tree, tooltip, popover, dialog and toast.

This is the minimal form of the design system, taken from `main` before the 55-family component work. It has two folders and nothing else:

```
src/
  css/     tokens, themes and the stylesheet for every component
  react/   the components, and the small controllers they attach
```

## Use

```tsx
import "@keel/ds/styles.css";
import { Button, TextField, Menu, Combobox } from "@keel/ds";
```

Import the stylesheet yourself, once, in your app. The package no longer imports it from the root entry, because a production build drops a side-effect CSS import from a barrel file, which made development and production differ.

Individual entries: `@keel/ds/react/menu`, `/react/popover`, `/react/dialog`, `/react/toast`, `/react/line-chart`, `/react/uplot`, `/extra`. Styles: `/styles.css` (everything), `/theme.css` (tokens only), `/components.css` (components without tokens), `/themes/default.css`, `/themes/macchiato.css`.

## How it is built

- **Native controls** (`Button`, `TextField`, `Select`, `Checkbox`, `Switch`, `Slider`, `Table`, `Alert` and so on) are thin wrappers. They put a `ui-*` class and a `data-variant` or `data-tone` attribute on a real element. CSS does the rest, so forms, validation and keyboard behaviour stay native.
- **Interactive components** (`Menu`, `Combobox`, `Tabs`, `Tree`, `Tooltip`, `Popover`, `Dialog`, `ToastViewport`) render their own markup and call `useController`. The controller in `src/react/controllers/<name>` owns ARIA, keys and focus. React owns the markup.
- **CSS** uses the layer order `ui.reset, ui.tokens, ui.base, ui.components, ui.utilities, app, themes, ui.preferences`, and `--ui-*` tokens. Product CSS goes in `@layer app`.

## Scripts

```sh
npm run lint        # biome
npm run typecheck   # tsc
npm run build       # bundles demo/ with Vite: a production smoke build
npm run dev         # serves demo/, a page that uses every kind of component
```

`demo/` is a small page for running the package. It is not part of the library and can be deleted.

## Tests

The `*.spec.ts(x)` files under `src/react` are the original Vitest specs. They need Vitest's browser provider and `vitest-browser-react`, which are not installed in this repository, so they have never run. `npm test` runs the typecheck only. Treat the specs as intent, not evidence, until the provider is wired.
