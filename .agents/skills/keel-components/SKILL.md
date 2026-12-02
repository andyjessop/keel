---
name: keel-components
description: Writes React components and pages in a Keel application, covering how components read the store themselves instead of receiving data through props, what props may carry, where each kind of component lives, pages, what React may hold locally, wrapping third-party widgets, state panels, keeping re-renders small, and component unit tests. Use only in a Keel application (one that depends on @keel/core) for any work on the React side.
---

# Components

## When you need this

Use this skill for any work on the React side of a Keel app: new components and pages, changes to existing ones, finding unnecessary re-renders, and component tests. Load `../keel/SKILL.md` first if you haven't.

The main rule: **a component that needs data from the store selects it itself.** Store data is never passed down through components that don't use it. Each component selects exactly what it draws, so a change in the store re-renders only the components that draw that value, and each component can be moved without touching the ones around it.

## Rules

- **K-01** React holds only interaction state, plus effects that wrap third-party widgets.
- **K-02** Components that need store data select it themselves.
- **K-03** Props carry identity, configuration and content. Components dispatch their own actions.
- **K-13** No design values through `style`.

Use the platform `Intl` APIs to format dates and numbers. Don't add an i18n library.

Declare components as `const` arrow functions with `FC` (`export const NoteList: FC = () => ...`). Biome's naming rule requires camelCase function declarations, and constants may be PascalCase.

For a shared control, read `../keel-ds-use/SKILL.md`. Look up its subpath in the export map, `keel:packages/ds/package.json`, and read the defining module (`keel:packages/ds/src/presentation/button.tsx` is a typical one) for its props and events. `keel:packages/ds/README.md` explains the layers, and `keel:apps/ds-catalogue` renders every control. Import each component from its own subpath, such as `@keel/ds/button`; the package has no root entry.

## Tasks

| Task | Read |
| --- | --- |
| Write a component that shows store data, or remove prop drilling | `store-access.md` |
| Decide where a component goes, write a page, or use state panels | `placement.md` |
| Decide whether some state can be local, or wrap a third-party widget | `local-state.md` |
| Find out why something re-renders, or make a list or form faster | `render-performance.md` |
| Write a component unit test | `unit-tests.md` |

## Review checklist

- No component receives store data it doesn't use itself, only to pass it on.
- Props are ids, configuration and content. Callbacks appear only on store-free shared components.
- Lists select ids, and rows select by id.
- Selectors are narrow and don't allocate.
- `useState`, `useReducer` and `useEffect` hold only interaction state or wrap a widget.
- Components are in the module that owns their meaning. Shared components have no store access.
- State panels stand alone, not inside a card or table wrapper.

## Done

If behaviour changed, it was proved in store tests first (K-14). Verify with `../keel-verify/SKILL.md`, in the browser.
