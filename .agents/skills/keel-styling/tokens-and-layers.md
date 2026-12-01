# Tokens and layers

## The layer order

The design system declares it in `theme.css`:

```css
@layer ui.reset, ui.tokens, ui.base, ui.components, ui.utilities, app, themes, ui.preferences;
```

Later layers win. Product CSS goes in `@layer app`, so it overrides the design system's components and utilities. Themes go in `@layer themes`, so they override product CSS. `ui.preferences` comes last, so reduced motion and increased contrast always win. Import `@keel/design-system/styles.css` once, in `src/app.tsx`, before the app's own CSS, as `keel:apps/starter/src/app.tsx` does.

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

These are from `keel:apps/notes/src/modules/notes/notes.css`. Spacing tokens are `--ui-space-1` to `--ui-space-8`, text colours include `--ui-text`, `--ui-text-secondary` and `--ui-text-muted`, surfaces include `--ui-surface`, `--ui-surface-raised` and `--ui-surface-sunken`, and radii are `--ui-radius-sm`, `--ui-radius-md`, `--ui-radius-lg` and `--ui-radius-pill`. `theme.css` has the full list.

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

## Styling the component families

The design system also ships framework-independent component families, such as menus, sliders and colour areas. Each one is a controller that attaches to markup the host has already written, and some have a thin custom element around it. A controller never decides how its part looks. It writes state and a few properties that CSS can read, and your theme and product CSS make the appearance. That split is what lets a family be restyled without touching its code.

A family exposes three things for styling. The first is the state of the part, written to `data-ui-state` as space-separated tokens (`disabled`, `open`, `selected`, `invalid` and so on), together with the `data-ui-ready`, `data-ui-activity` and `data-ui-result` attributes. The second is the registered `data-ui-*` extensions, which are separate attributes for things that only some families have, such as the actual side of a positioned popup or the range position of a calendar date. The third is a short list of custom properties that the controller owns and writes, such as `--ui-meter-percentage` on a meter or `--ui-color-area-preview` on a colour area. The full token list and the extension list are in `keel:packages/design-system/src/internal/state.ts`. Each family's consumer doc (`keel:packages/design-system/docs/components/<family>.md`) has a "State for styling" section or equivalent that says which of these that family writes, and which properties it owns.

Style the family with those hooks and nothing else. Match on the state token or the extension in your CSS, inside `@layer app`, and read an owned property with `var()`. Do not write an owned property yourself, because the controller overwrites it. The controller also writes functional geometry inline, meaning `position`, `touch-action` and the position of a thumb or popup, so leave those alone in your CSS and style the surroundings instead. Keep to the same rules as everywhere else: design values are tokens, nothing is unlayered or `!important`, and no design value goes through React's `style`. Families are light DOM, so ordinary product CSS applies to them directly.

## Palette and density in one area

Change palette, spacing or density at an explicit boundary, so the tokens derived from them recompute: `data-ui-theme="light|dark|auto"`, `data-ui-density="compact|comfortable|spacious"`, or `data-ui-scope`. The design system's `Theme` component renders such a boundary. A CSS alias resolves where it is declared, so declare product aliases at the scope where their inputs change.

## No inline style

Never set custom properties or design values through `style`. Put them on a class in `@layer app` and apply the class. `style` is only for values measured at runtime that CSS can't express, such as pointer coordinates.

```tsx
<Stack className="notes-fields" />                                  // right
<Stack style={{ "--ui-stack-gap": "var(--ui-space-4)" }} />          // fails no-inline-theme-style
```

To fix a `no-inline-theme-style` failure, move the property into a class in the module's CSS and apply the class.
