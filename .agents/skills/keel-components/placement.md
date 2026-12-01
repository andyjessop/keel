# Where components go

Components are organised by who owns their meaning, not by size or appearance. There are no app-wide `widgets/`, `layouts/` or `pages/` folders.

| Kind | Store access | Lives in |
| --- | --- | --- |
| Primitives: controls, surfaces, tables, badges, overlays | Never | `@keel/design-system` |
| Shared presentation: repeated layouts with no domain meaning, such as a page header | Never. They take values, slots and callbacks. | `src/shared/components/` |
| Domain components: anything with business meaning, however small | Yes, selecting by id | The owning module |
| Widgets and workflows: coherent regions or operations | Yes | The owning module |
| Layouts, such as an app shell | Yes, for their own state | The module that owns them |
| Pages, one per route | Yes, but mostly composition | The owning module, registered in `src/pages.ts` |

These fit together. Shared components never touch the store, so they can go anywhere. Anything that needs store data is a domain component in the module that owns the data. If a "shared" component would need store data, it belongs to a module.

The framework-independent component families in `@keel/design-system` are a separate case. Their controllers (under `behaviours/`) and custom elements (under `elements/`) are plain DOM code with no React in their graph, so they aren't React components and the rows above don't describe them. A family never touches the store, and nothing in the family needs to live in a module for that reason. A Keel app that uses one from a React component is wrapping a third-party widget, so the React side is an effect that attaches the controller and cleans it up on unmount, and anything the user did that matters goes to the store as an action. `local-state.md` describes that pattern. The Keel apps in this repository don't use the families yet, so there is no example to copy. Read each family's consumer doc in `keel:packages/design-system/docs/components/` before using it.

Being used by two modules doesn't move a domain component into `shared/`. The owning module exports it from `public.ts`. Default to private, and expose a component only when a second consumer needs it today.

## Pages

Each route renders exactly one page, registered with a static import in `src/pages.ts`. One screen per file. Pages render only when their route's resolution is `ready`, so a page can assume its required data is present and needn't handle its own "not loaded" case for that data. Layouts that stay mounted across child routes wrap the page in `src/app.tsx` (`../keel-requirements/rendering.md`).

## State panels

Empty, unavailable and error states are the design system's `Empty`, with a `title`, a `description` and an optional `action` (see "Standalone state panels" in `keel:packages/design-system/README.md`). `Empty` owns its surface, border, spacing and content, and stands alone. Never nest them inside a card, bordered panel or table wrapper. Render the card or table only in the content branch, and let the state panel replace the whole surface:

```tsx
{ids.length === 0 ? (
  <Empty title="No notes yet" description="Notes you write appear here." />
) : (
  <Table className="notes-table">...</Table>
)}
```

This is from `keel:apps/notes/src/modules/notes/react/note-list.tsx`. Put the subject in the panel's heading, so it makes sense on its own. Unavailable states are muted grey, and states differ by wording and icons as well as colour.

## Boundaries that should survive a redesign

- A widget that shows one resource takes its id. The page decides which resource; the widget never picks "the latest".
- Historical rows (activity, earlier revisions) show values captured at the time, looked up by the history entry's id, never by resolving the current resource.
- Share badge styling, not status policy.
- A workflow's state and actions are shared by its dialog, drawer and full-page versions. The visual host doesn't own submission or eligibility.
- Changing tabs to a menu, cards to a list, or a dialog to a page shouldn't move domain ownership or duplicate Redux logic.
