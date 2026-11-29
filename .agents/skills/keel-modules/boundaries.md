# Module boundaries

## `public.ts`

A module's `public.ts` is the only file other modules may import. It re-exports what the module offers:

```ts
// src/modules/skills/public.ts
export { selectSkillIds, selectSkillName, skillArchived } from "./redux.ts";
export { skillsLoaded, skillExists } from "./requirements.ts";
export { SkillBadge } from "./react/skill-badge.tsx";
export type { Skill } from "./redux.ts";
```

Export something only when another module uses it today. Default to private. Never export the slice's whole state shape for others to reach into. Export selectors instead, so the module can change its state without breaking others.

Root files (`store.ts`, `pages.ts`, `requirements.ts`, `test/`) may import a module's files directly, because composing modules is their job. The `module-boundaries` rule allows this for root files only, and checks every import between modules and from `shared/`. Its implementation is `moduleBoundaries` in `keel:packages/lint/src/rules.mjs`.

## Direction

Dependencies between modules point one way and never form a cycle. A layout module such as an app shell may compose feature modules. Feature modules don't import the shell. Shared presentation in `src/shared/components/` never imports any module.

When two modules seem to need each other, one of these is usually true:

- **One module owns a concept the other uses.** Move the concept to its owner, and import it one way.
- **Both react to the same event.** Each module listens for the other's public action in its own middleware, instead of calling into the other.
- **The shared part is a third business area.** Make it a module of its own, which both import.

## Moving code between modules

1. Find every import of what you're moving, including in tests.
2. Move it to the module that owns its meaning, and export it from that module's `public.ts` if others use it.
3. Update the imports to use `public.ts`.
4. Run the store tests. Their assertions shouldn't change; only imports should.
5. Run `npm run lint` to check boundaries.

## Fixing a `module-boundaries` failure

The rule reports either a private import (`modules/a` imports `modules/b/redux.ts`) or a cycle. For a private import, export the thing from `b/public.ts` and import it from there. Before you do, check that `a` should be using it at all. For a cycle, use the list under "Direction" to decide which way the dependency should point.
