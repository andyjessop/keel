# Module layout

## The simplest module

```text
src/modules/skills/
  redux.ts        slice, selectors, thunks, middleware, injected endpoints
  react.tsx       the page or main component
  public.ts       what other modules may import
```

Add `requirements.ts` when the module offers requirements to routes, `skills.css` for its styles (imported by `src/app.tsx`, not by the module, so the module imports cleanly in Node), and `*.store.test.ts` files beside the behaviour they prove. `keel:apps/notes/apps/web/src/modules/session/` is a module of this shape.

## Growing a module

When a module has several slices or several screens, switch to folders:

```text
src/modules/skills/
  redux/
    catalogue.ts      one slice per file
    editor.ts
  react/
    skill-list.tsx
    skill-detail.tsx
    skill-editor.tsx
  react.tsx           the module's pages, which pages.ts imports
  public.ts
  requirements.ts
  skills.css
```

A module with one slice and many components keeps a root `redux.ts` and moves the components into `react/`. `keel:apps/notes/apps/web/src/modules/notes/` has a `redux/` folder (`catalogue.ts` for the list and archiving, `editor.ts` for the form, `access.ts` for what to drop when a notebook is lost) and a `react/` folder. `keel:apps/notes/apps/web/src/modules/notebooks/` is a second module: the notebooks a person belongs to, which one is open (read from the URL), who belongs to it, and what to do when access ends. The notes module imports it through `public.ts`, never the other way, so a feature that needs both (a store test of losing access) lives at the root, as `keel:apps/notes/apps/web/src/shared-notebooks.store.test.ts` does.

## Naming rules

The `module-layout` lint rule enforces these:

- Files are kebab-case and named after the slice or screen they cover: `catalogue.ts`, `skill-detail.tsx`. Store tests (`notes.store.test.ts`) and CSS sit at the module root too.
- The layer is never part of a file name: `catalogue-redux.ts` and `detail-react.tsx` are forbidden.
- A module has either a root `redux.ts` or a `redux/` folder, never both.
- Only `react.tsx` may be a `.tsx` file at the module root.

## One slice, one file

Everything for a slice lives in its file: the reducer, actions, selectors, thunks, listener middleware and the endpoints it owns. Don't spread one slice across files. If a file is getting large, look for a second slice inside it: a separate piece of state with its own actions is a separate slice.

## When to create a new module

Create a module for a new business area: a new noun the user would recognise, with its own data and actions. Don't create one for a single component, for a technical layer ("api", "utils"), or for code shared by two modules. That code belongs to whichever module owns its meaning, and the other module imports it through `public.ts`.
