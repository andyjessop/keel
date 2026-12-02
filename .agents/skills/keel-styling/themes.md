# Application themes

A theme gives a product its look by setting the design system's input tokens. Components keep working unchanged, because they only ever read tokens. A product's theme lives in the app, never in the design system.

## Appearance and theme are separate

- **Appearance** is light, dark or system, set as `data-ui-theme` on `<html>`. The design system switches tokens with `light-dark()`.
- **Theme** is the named set of token values, set as `data-app-theme` on `<html>`. An app with one look sets it once in `index.html`, so it is in place at first paint, and never changes it. `@keel/ds` ships three packs: `default` (`@keel/ds/themes/default.css`, which Notes and the starter select), `tide` (`@keel/ds/themes/tide.css`, which the Service Desk pilot in the catalogue selects) and `macchiato` (`@keel/ds/themes/macchiato.css`, opt-in). Import the pack after `@keel/ds/styles.css`, as `keel:apps/starter/apps/web/src/app.tsx` does. The catalogue's own entry does not load Tide, and the pilot's does, which is the pattern to copy: a pack costs nothing in an entry that does not import it.

Both are browser preferences, kept out of the store (`../keel-components/local-state.md`).

## Creating a theme

1. Read the design system's theme contract, `keel:packages/ds/src/css/theme.css`, to see which input tokens it derives everything else from. Colour inputs come in `-light` and `-dark` pairs, such as `--ui-accent-light` and `--ui-accent-dark`. `keel:packages/ds/src/css/themes/tide.css` is a complete pack to copy the structure from. The shipped `default.css` only adds aliases for the baseline palette that `theme.css` already defines.
2. Write `src/themes/<name>.css`. Set both the light and dark value of each input on `:root[data-app-theme='<name>']`, inside `@layer themes`:

```css
@layer themes {
  :root[data-app-theme="skillfiles"] {
    --ui-accent-light: #2457d6;
    --ui-accent-dark: #7aa2ff;
    --ui-surface-light: #ffffff;
    --ui-surface-dark: #14161a;
    --ui-font-sans: "Geist Variable", system-ui, sans-serif;
    --ui-radius-md: 0.5rem;
  }
}
```

3. Never nest it as `@layer app.themes`, because plain `@layer app` rules would then outrank it.
4. Import it after the design system's styles, and set `data-app-theme` on `<html>`.
5. Reapply derived exceptions at nested scheme, scope and density boundaries, as `keel:packages/ds/src/css/themes/tide.css` does. Check keyboard focus, readable contrast and both appearances at those boundaries.
6. Self-host the theme's fonts and icon sprite in the app.

## Porting an existing look into a theme

When a product already has a design (for example, its own stylesheet and tokens) and moves onto Keel, the theme must reproduce it exactly:

1. **List every value** in the existing design: colours, fonts, sizes, spacing, radii, shadows, motion, icons.
2. **Map each one** to the design system's input token with the same meaning. Record the ones that have no matching input.
3. **For each unmapped value,** either use a module-prefixed property in the module that needs it (`tokens-and-layers.md`), or, if it is a component the design system lacks, build that component in the owning module, styled with the theme's tokens.
4. **Compare screenshots** of every existing screen, before and after, in light and dark, at desktop and phone widths. Any difference must be a deliberate choice the user agreed to, never drift.
