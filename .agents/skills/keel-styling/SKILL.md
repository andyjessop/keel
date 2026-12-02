---
name: keel-styling
description: Styles a Keel application with @keel/ds, covering design tokens, cascade layers, module-prefixed custom properties, component hooks, scopes for palette and density, and application themes that set the design system's inputs for light and dark. Use only in a Keel application (one that depends on @keel/core) for any CSS work, including creating a product's theme, or when the no-inline-theme-style lint rule fails.
---

# Styling

## When you need this

Use this skill for any CSS in a Keel app: styling a module, overriding a design-system component, adjusting density or palette in one area, or creating the app's theme. Load `../keel/SKILL.md` first if you haven't.

## Rules

- **K-13** Every value that expresses a design choice is a CSS custom property: colour, type, spacing, size, border, radius, shadow, icon treatment, motion and stacking order. Product CSS is in `@layer app`, themes in `@layer themes`. Never unlayered CSS, never `!important`, and never design values through React's `style`.

Purely structural values may stay literal: `display: flex`, `position: fixed`, `auto`, zero, `100%`, off-screen transforms.

The design system's tokens and their rules are its public contract: `keel:packages/ds/src/css/theme.css` defines every `--ui-*` token, and its header comment explains the palette, scopes and component hooks. `keel:packages/ds/README.md` explains the stylesheet entries and the named themes. Read the part you need before choosing a token.

## Tasks

| Task | Read |
| --- | --- |
| Style a module, or add a custom property | `tokens-and-layers.md` |
| Override a design-system component, or change density or palette in one area | `tokens-and-layers.md` |
| Fix a `no-inline-theme-style` lint failure | `tokens-and-layers.md` |
| Style an interactive `@keel/ds` widget (menu, combobox, dialog, tabs, tree) | `tokens-and-layers.md` |
| Create or change an application theme | `themes.md` |

## Review checklist

- Every design value is a `var(--ui-*)` token or a module-prefixed property defined from one.
- No token's literal value is copied, and no unrelated token is borrowed for its value.
- Product CSS is in `@layer app`, themes in `@layer themes`, nothing unlayered or `!important`.
- No `style` prop sets a custom property or design value.
- Private `--_ui-*` properties are never used, and no product tokens were added to the design system.
- Component hooks are set on a class where needed, not globally.

## Done

Run `npm run lint`, then verify with `../keel-verify/SKILL.md`, with screenshots in light and dark at desktop and phone widths.
