---
name: keel-change-presentation
description: "Read this when the requested Keel change is to how an existing feature looks or is laid out and the user should still be able to do exactly the same things. Moving an editor from a dialog into a drawer is one example. It guides the change across markup, components and styles, then checks the result in the running UI at the relevant sizes and themes. If the design introduces a new action or changes what gets saved, use keel-build-feature for that behaviour."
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

Choose shared components with `../keel-ds-use/SKILL.md`. Exercise focus, native submission, controlled values and the selected theme on the changed screen.
