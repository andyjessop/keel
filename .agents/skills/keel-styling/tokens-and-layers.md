# Tokens and layers

## The layer order

The design system declares it in `theme.css`:

```css
@layer ui.reset, ui.tokens, ui.base, ui.components, ui.utilities, app, themes, ui.preferences;
```

Later layers win. Product CSS goes in `@layer app`, so it overrides the design system's components and utilities. Themes go in `@layer themes`, so they override product CSS. `ui.preferences` comes last, so reduced motion and increased contrast always win. Import `@keel/ds/styles.css` once, in `src/app.tsx`, before the app's own CSS, and import each module's stylesheet there too (the modules themselves import no CSS, so the store graph loads in Node without a bundler), as `keel:apps/starter/apps/web/src/app.tsx` does. The package only paints the page font, text colour and canvas inside a `.ui-theme` boundary, so the app's `<body>` carries that class in `index.html` (`keel:apps/starter/apps/web/index.html`).

## Using tokens

Use a public `--ui-*` token when its meaning fits:

```css
@layer app {
  .notes-updated {
    color: var(--ui-text-muted);
  }
  .notes-heading {
    align-items: center;
    justify-content: space-between;
  }
}
```

These are from `keel:apps/notes/apps/web/src/modules/notes/notes.css`. Spacing tokens are `--ui-space-1` to `--ui-space-8`, text colours include `--ui-text`, `--ui-text-secondary` and `--ui-text-muted`, surfaces include `--ui-surface`, `--ui-surface-raised` and `--ui-surface-sunken`, and radii are `--ui-radius-sm`, `--ui-radius-md`, `--ui-radius-lg` and `--ui-radius-pill`. `theme.css` has the full list.

Never copy a token's current value (`#1a1b26`, `12px`), and never borrow a token whose meaning doesn't fit because its value happens to match.

## Module properties

When no token fits, declare a descriptive property prefixed with the module's name on the module's root element, with a default derived from a token where possible, and use it with `var()`:

```css
@layer app {
  .notes-page {
    --notes-page-width: 48rem;
    max-inline-size: var(--notes-page-width);
    margin-inline: auto;
    padding-block: var(--ui-space-6);
  }
}
```

Keep unavoidable literals inside these declarations, not scattered through rules. Never add product tokens to the design system, and never use its private `--_ui-*` properties.

## Overriding a design-system component

Components expose documented hooks named `--ui-<component>-*`. Set them on a class at the place that needs them, and leave them unset everywhere else. Setting a hook globally to an alias freezes its fallback.

```css
@layer app {
  .notes-fields { --ui-stack-gap: var(--ui-space-4); }
}
```

```tsx
<Stack className="notes-fields" />
```

## Styling interactive widgets

Most `@keel/ds` components are native elements with a class: a `Button` is a `<button class="ui-button">`, and its look comes from tokens and `--ui-button-*` hooks. The interactive widgets (menus, comboboxes, dialogs, tabs, trees) add a little state of their own, and they show it through attributes that CSS can read. Typical ones are `data-variant` and `data-tone` for the chosen look, `data-loading` while a button is pending, `data-ui-anchor-side` and `data-ui-anchor-align` for where a popup actually opened, and the ARIA state a screen reader also hears (`aria-expanded`, `aria-selected`, `aria-pressed`, `aria-invalid`, `aria-current`). The widget's own stylesheet in `keel:packages/ds/src/css/` shows which attributes it matches, and the catalogue (`keel:apps/ds-catalogue`) shows each widget in its states.

Style a widget with those attributes and the documented hooks, and nothing else. Match the attribute in your CSS, inside `@layer app`, and leave the widget's `--_ui-*` properties and its inline geometry (position, size of a popup) alone. Keep to the same rules as everywhere else: design values are tokens, nothing is unlayered or `!important`, and no design value goes through React's `style`. The components render ordinary DOM, so product CSS applies to them directly.

## Palette and density in one area

Change palette, spacing or density at an explicit boundary, so the tokens derived from them recompute: `data-ui-theme="light|dark|auto"`, `data-ui-density="compact|comfortable|spacious"`, or `data-ui-scope`. The design system's `Theme` component renders such a boundary. A CSS alias resolves where it is declared, so declare product aliases at the scope where their inputs change.

## No inline style

Never set custom properties or design values through `style`. Put them on a class in `@layer app` and apply the class. `style` is only for values measured at runtime that CSS can't express, such as pointer coordinates.

```tsx
<Stack className="notes-fields" />                                  // right
<Stack style={{ "--ui-stack-gap": "var(--ui-space-4)" }} />          // fails no-inline-theme-style
```

To fix a `no-inline-theme-style` failure, move the property into a class in the module's CSS and apply the class.
