# Tokens and layers

## The layer order

The design system declares it in `theme.css`:

```css
@layer ui.reset, ui.tokens, ui.base, ui.components, ui.utilities, app, themes, ui.preferences;
```

Later layers win. Product CSS goes in `@layer app`, so it overrides the design system's components and utilities. Themes go in `@layer themes`, so they override product CSS. `ui.preferences` comes last, so reduced motion and increased contrast always win. Import `@keel/ds/styles.css` once, in `src/app.tsx`, before the app's own CSS, as `keel:apps/starter/apps/web/src/app.tsx` does.

## Using tokens

Use a public `--ui-*` token when its meaning fits:

```css
@layer app {
  .notes-updated {
    color: var(--ui-text-muted);
  }
  .notes-body-field {
    display: grid;
    gap: var(--ui-space-2);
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

## Palette and density in one area

Change palette, spacing or density at an explicit boundary, so the tokens derived from them recompute: `data-ui-theme="light|dark|auto"`, `data-ui-density="compact|comfortable|spacious"`, or `data-ui-scope`. The design system's `Theme` component renders such a boundary. A CSS alias resolves where it is declared, so declare product aliases at the scope where their inputs change.

## No inline style

Never set custom properties or design values through `style`. Put them on a class in `@layer app` and apply the class. `style` is only for values measured at runtime that CSS can't express, such as pointer coordinates.

```tsx
<Stack className="notes-fields" />                                  // right
<Stack style={{ "--ui-stack-gap": "var(--ui-space-4)" }} />          // fails no-inline-theme-style
```

To fix a `no-inline-theme-style` failure, move the property into a class in the module's CSS and apply the class.
