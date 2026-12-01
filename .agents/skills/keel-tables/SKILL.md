---
name: keel-tables
description: "Read this when building or changing a table of data on a Keel screen. It shows when to use Table or DataTable in @keel/ds, how to arrange columns and numeric values, and how to provide row actions and copy controls consistently. It also explains how each row reads its own data by ID so an update to one record need not redraw every row."
---

# Tables

## When you need this

Use this skill when adding or changing a table of data. Load `../keel/SKILL.md` first if you haven't, and `../keel-components/store-access.md` for how rows read the store.

## Rules

- **K-02** Rows select their own data by id. The table selects only ids.
- **K-13** Table styling uses tokens, in `@layer app`.

## Choosing the component

- **`Table`** (from `@keel/ds/table`) for lists the server pages or filters, which is the usual case. It is a styled `<table>`; you write the rows. For a table that scrolls sideways inside a card, wrap it in `TableFrame` (`@keel/ds/table-frame`), and use `Pagination` (`@keel/ds/pagination`) when the server pages the list. The owner of the list decides the page, the sort and what each row may do.
- **`DataTable`** (from `@keel/ds/data-table`) only for small, bounded sets the client already holds in full, where sorting and paging in the browser is right. It sorts and pages `rows` itself, ten at a time by default, and keeps that state locally. Its props and limits are in `keel:packages/ds/src/react/data-table.tsx`.

For server pages, the feature owns the applied query, the total and any selection that spans pages: passing one server page to `DataTable` would sort and slice only those rows. `ColumnsChooser` (`@keel/ds/columns-chooser`) discloses optional columns, and the required ones stay visible.

The package has no separate table behaviour controller, custom element or grid for large data. If a screen needs keyboard grid navigation, column resizing, row dragging or virtualisation, that is new design-system work and belongs to `../keel-ds-contribute/SKILL.md`, not to a table in an app.

## Rows and columns

- **Prefer one line per row:** the primary value, then a muted secondary fact after a `·` separator. Use a two-line cell only when a column deliberately carries two layers of information, with the primary line first and the secondary line smaller.
- **Text columns** are left-aligned.
- **Numeric columns** (counts, quantities, money) are right-aligned, with `data-numeric` on both the `<th>` and every `<td>`.
- **The actions column** is always last and right-aligned, with one class on its header and cells, defined in the module's CSS (`notes-actions` in the notes example).
- **Column meaning belongs to the owning module.** Only geometry and action styling are shared between tables.

## Row actions

- Use icon-only outline buttons: `IconButton` from `@keel/ds/icon-button` with an `aria-label` that names the item, such as "Archive Alpha". It is outline by default and requires an accessible name, so a nameless icon button does not compile.
- Destructive actions use `tone="danger"`.
- Wrap several actions in an inline flex container in the actions cell.
- Don't mix ghost and outline icon buttons in an actions column.
- "Open" is an icon button too, never a text link in the actions column.
- If the row itself is clickable, handle links inside it as `../keel-routing/navigation.md` describes.

## Copy controls

Copy controls are the exception to the outline-button rule. Wrap copyable monospace values, such as an id, in `CopyableCode` (`@keel/ds/copyable-code`, with a `value` and a `label` for the copy control), inline with the value and not in the actions column. Use a bare `CopyButton` (`@keel/ds/copy-button`) only when there's no code-like value to wrap.

## Rows

This is `keel:apps/notes/apps/web/src/modules/notes/react/note-list.tsx`, shortened:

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

`NoteRow` is `memo`ised and selects its own fields, and its archive action is an `IconButton` named `Archive <title>` (`../keel-components/store-access.md`). The empty state replaces the whole table, never sits inside it (`../keel-components/placement.md`).

## Review checklist

- `Table` or `DataTable` chosen as above, each imported from its own `@keel/ds` subpath.
- Numeric columns carry `data-numeric` on header and cells, and the actions column is last and right-aligned.
- Row actions are `IconButton`s with row-specific names, and destructive ones use the danger tone.
- The table selects ids, and rows select by id.

## Done

Verify with `../keel-verify/SKILL.md`, with screenshots at desktop and phone widths.
