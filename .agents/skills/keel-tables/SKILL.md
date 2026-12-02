---
name: keel-tables
description: Builds data tables in a Keel application with @keel/design-system, covering row density, column alignment, row actions as icon buttons, copy controls, choosing Table or DataTable, and rows that select their own data by id. Use only in a Keel application (one that depends on @keel/core) when adding or changing a table.
---

# Tables

## When you need this

Use this skill when adding or changing a table of data. Load `../keel/SKILL.md` first if you haven't, and `../keel-components/store-access.md` for how rows read the store.

## Rules

- **K-02** Rows select their own data by id. The table selects only ids.
- **K-13** Table styling uses tokens, in `@layer app`.

## Choosing the component

- **`Table`** (from `@keel/design-system`) for lists the server pages or filters, which is the usual case. It is a styled `<table>`; you write the rows.
- **`DataTable`** (from `@keel/design-system/extra`) only for small, bounded sets the client already holds in full, where sorting and filtering in the browser is right. Its limits are in `keel:packages/design-system/src/extra/index.tsx`.
- **The interactive table family** (`@keel/design-system/behaviours/table`, with an optional `@keel/design-system/elements/table`) is a different kind of thing. It is a framework-independent controller that attaches to a `<table>` the host has already rendered and adds keyboard grid navigation, row selection, sort requests, column resizing, drag-and-drop reordering, hierarchy and virtualisation. It never renders the rows itself, and it doesn't use React or the store. It is not a replacement for `Table` in an ordinary list. Its consumer doc, `keel:packages/design-system/docs/components/table.md`, says which parts are built and which are not yet, and you should read it before relying on any feature.

## Rows and columns

- **Prefer one line per row:** the primary value, then a muted secondary fact after a `·` separator. Use a two-line cell only when a column deliberately carries two layers of information, with the primary line first and the secondary line smaller.
- **Text columns** are left-aligned.
- **Numeric columns** (counts, quantities, money) are right-aligned, with `data-numeric` on both the `<th>` and every `<td>`.
- **The actions column** is always last and right-aligned, with one class on its header and cells, defined in the module's CSS (`notes-actions` in the notes example).
- **Column meaning belongs to the owning module.** Only geometry and action styling are shared between tables.

## Row actions

- Use icon-only outline buttons: the design system's `Button` with `className="ui-icon-button"`, `variant="outline"` and an `aria-label` that names the item, such as "Archive Alpha".
- Destructive actions use `tone="danger"`.
- Wrap several actions in an inline flex container in the actions cell.
- Don't mix ghost and outline icon buttons in an actions column.
- "Open" is an icon button too, never a text link in the actions column.
- If the row itself is clickable, handle links inside it as `../keel-routing/navigation.md` describes.

## Copy controls

Copy controls are the exception to the outline-button rule. Wrap copyable monospace values, such as an id, in `CopyableCode`, inline with the value and not in the actions column. Use a bare `CopyButton` only when there's no code-like value to wrap.

## Rows

This is `keel:apps/notes/src/modules/notes/react/note-list.tsx`, shortened:

```tsx
export const NoteList: FC = () => {
  const ids = useAppSelector(selectNoteIds);
  return ids.length === 0 ? (
    <Empty title="No notes yet" description="Notes you write appear here." />
  ) : (
    <Table className="notes-table">
      <thead>
        <tr><th>Title</th><th>Updated</th><th className="notes-actions">Actions</th></tr>
      </thead>
      <tbody>{ids.map((id) => <NoteRow key={id} id={id} />)}</tbody>
    </Table>
  );
};
```

`NoteRow` is `memo`ised and selects its own fields (`../keel-components/store-access.md`). The empty state replaces the whole table, never sits inside it (`../keel-components/placement.md`).

## Review checklist

- `Table` or `DataTable` chosen as above.
- Numeric columns carry `data-numeric` on header and cells, and the actions column is last and right-aligned.
- Row actions are outline icon buttons with names, and destructive ones use the danger tone.
- The table selects ids, and rows select by id.

## Done

Verify with `../keel-verify/SKILL.md`, with screenshots at desktop and phone widths.
