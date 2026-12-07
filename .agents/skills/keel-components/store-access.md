# Reading the store from components

## Why

When a parent selects data and hands it to its children, every change to that data re-renders the parent and everything below it, including children that don't use the part that changed. The parent also has to know what each child needs, so changing a child means changing its parent. When each component selects what it draws, a change re-renders only the components that draw that value, and components can be moved or redesigned independently.

## What props may carry

- **Identity.** The id of the thing to show: `<NoteRow id={id} />`. The component looks the thing up itself.
- **Configuration.** Static choices made by the parent: a variant, a size, a label, a heading level.
- **Content.** `children` and other slots.

A component that responds to a user action dispatches the action itself, rather than receiving an `onSomething` callback from a parent that dispatches it. Callbacks are for shared presentation components that have no store access.

## The pattern

```tsx
// Avoid: the list selects every note and drills each one into the row.
const NoteList: FC = () => {
  const notes = useAppSelector(selectAllNotes);
  return notes.map((note) => <NoteRow key={note.id} note={note} />);
};

// Prefer: the list selects ids; each row selects its own fields.
const NoteList: FC = () => {
  const ids = useAppSelector(selectNoteIds);
  return ids.map((id) => <NoteRow key={id} id={id} />);
};
```

This is the row from `keel:apps/notes/apps/web/src/modules/notes/react/note-row.tsx`:

```tsx
export const NoteRow: FC<{ id: string }> = memo(function NoteRow({ id }) {
  const dispatch = useAppDispatch();
  const title = useAppSelector((state) => selectNoteTitle(state, id)) ?? "";
  const updatedAt = useAppSelector((state) => selectNoteUpdatedAt(state, id));
  const archiving = useAppSelector((state) => selectIsArchiving(state, id));
  return (
    <tr>
      <td>
        <a href={router.href("notes.detail", { params: { noteId: id } })}>{title}</a>
      </td>
      <td className="notes-updated">{updatedAt ? updated.format(new Date(updatedAt)) : null}</td>
      <td className="notes-actions">
        <Button className="ui-icon-button" variant="outline" tone="danger" aria-label={`Archive ${title}`}
          disabled={archiving} onClick={() => void dispatch(archiveNote(id))}>
          ×
        </Button>
      </td>
    </tr>
  );
});
```

Use the typed hooks from `src/hooks.ts`, `useAppSelector` and `useAppDispatch`. Selectors that take an id are exported from the module and called inline.

## Where the line is

The rule is about passing store data *through* components. Handing a value to a leaf that only draws it is fine. Above, `NoteRow` passes `title` and `archiving` into the design system's `Button`. Those are primitives with no store access, and the value goes one level, into the component that draws it. What isn't allowed is a component receiving store data it doesn't use itself, only to forward it.

## Removing prop drilling

1. Find a prop that carries store data and that the receiving component only passes on.
2. Replace it with the id the data belongs to, or with nothing if the data isn't per-item.
3. Move the selector into the component that draws the value.
4. If several components now select the same derived value, make one memoised selector in the module and share it (`../keel-state/selectors.md`).
5. Check that the parent no longer selects what it used to pass down.
