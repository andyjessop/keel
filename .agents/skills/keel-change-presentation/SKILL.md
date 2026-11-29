---
name: keel-change-presentation
description: Changes how a Keel application looks or is laid out without changing its behaviour, including styling, markup, component structure, layout, restyling to match a design, and moving a workflow between a dialog, drawer and page. Use only in a Keel application (one that depends on @keel/core). Not for changes to what the app does or shows (keel-build-feature) or for bugs in state (keel-fix-bug).
---

# Change presentation

## When to use this skill

Use it when only the look, layout or structure of the UI changes, and the store keeps behaving exactly as before. If the change needs a new action, new state, or a selector that does more than read existing data, it isn't presentation-only: switch to `../keel-build-feature/SKILL.md`.

## Steps

1. **Load `../keel/SKILL.md`.**
2. **Confirm it is presentation-only.** Check that the store keeps the same actions, state and behaviour. When in doubt, it's a feature.
3. **Take "before" screenshots** of every screen you will change, in light and dark, at desktop and phone widths. You need them to show that only the intended change happened.
4. **Change the components** with `../keel-components/SKILL.md`. Keep components reading their own data, and keep domain ownership where it is when the visual host changes (`../keel-components/placement.md`, "Boundaries that should survive a redesign").
5. **Change the styles** with `../keel-styling/SKILL.md`, and `../keel-tables/SKILL.md` for tables.
6. **Show behaviour didn't move.** Run the existing store tests unchanged (`../keel-store-tests/SKILL.md`). If a store test has to change, the change wasn't presentation-only.
7. **Verify** with `../keel-verify/SKILL.md`, comparing "after" screenshots with "before".

## Done

Done when the store tests pass unchanged and the screenshots show the intended change and nothing else.
