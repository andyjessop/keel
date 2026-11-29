---
name: keel-review
description: Reviews a change or pull request in a Keel application against Keel's rules, running the review checklist of each part of the framework it touches and reporting each finding with the rule it breaks, its consequence and the smallest fix. Use only in a Keel application (one that depends on @keel/core) when asked to review code. Not for making the fixes (use the goal skill that fits each fix).
---

# Review a change

## When to use this skill

Use it when asked to review a change or pull request in a Keel app. The output is findings, not fixes, unless the user asks for fixes too.

## Steps

1. **Load `../keel/SKILL.md`.** Its rules are what findings cite.
2. **Read the change in full**, including tests, and work out which parts of the framework it touches.
3. **Run each touched part's checklist.** Load each matching capability skill and go through its "Review checklist":

| The change touches | Load |
| --- | --- |
| Modules, `public.ts`, root files | `../keel-modules/SKILL.md` |
| Slices, selectors, thunks, listeners | `../keel-state/SKILL.md` |
| Routes, navigation, links | `../keel-routing/SKILL.md` |
| `requirements.ts` or requirement definitions | `../keel-requirements/SKILL.md` |
| Endpoints | `../keel-endpoints/SKILL.md` |
| Live queries | `../keel-live/SKILL.md` |
| Forms | `../keel-forms/SKILL.md` |
| Components and pages | `../keel-components/SKILL.md` |
| CSS | `../keel-styling/SKILL.md` |
| Tables | `../keel-tables/SKILL.md` |
| Error handling or messages | `../keel-errors/SKILL.md` |

4. **Check the evidence.** A behaviour change needs store tests that prove it and could fail (K-14). Check that any claimed verification matches what was actually run.
5. **Report the findings**, most consequential first. Each finding gives:
   - the rule it breaks (K-number), or "correctness" for a bug no rule covers;
   - where it is, as a file and line;
   - what goes wrong because of it, concretely;
   - the smallest fix.

   Leave out style preferences that no rule or lint covers.

## Done

Done when every touched part's checklist has been run and each finding names a rule, a place and a consequence.
