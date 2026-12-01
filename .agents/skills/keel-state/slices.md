# Slices and reducers

## What goes in a module's slice

A module's slice holds the state the module owns that isn't server data and isn't shareable in the URL. Typically that's UI state with meaning: which rows are selected, which sections are expanded, whether a dialog is open and for which item, a wizard's current step, a draft, and the status and error of an operation the module runs.

It doesn't hold:

- **Server data.** That lives in the API slice, through endpoints. Select it from there.
- **Shareable view state.** Filters, sorting, pagination and tabs go in the route query.
- **Form state.** That's a `@keel/form` slice of its own.
- **Anything derivable.** If it can be computed from other state, compute it in a selector.

## Normalise collections

Store collections by id with a separate ordered list of ids:

```ts
interface SelectionState {
  byId: Record<string, { selected: boolean; expanded: boolean }>;
  order: string[];
}
```

Rows can then select their own entry by id, and changing one entry changes only that entry's reference.

## A slice

`notesUi` in `keel:apps/notes/apps/web/src/modules/notes/redux/catalogue.ts` is a complete example, with a status union and the thunk that drives it. The shape:

```ts
import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

interface SkillsUiState {
  selectedIds: Record<string, true>;
  archiveDialogFor: string | null;
}

const initialState: SkillsUiState = { selectedIds: {}, archiveDialogFor: null };

const skillsUi = createSlice({
  name: "skillsUi",
  initialState,
  reducers: {
    skillSelected(state, action: PayloadAction<string>) {
      state.selectedIds[action.payload] = true;
    },
    skillDeselected(state, action: PayloadAction<string>) {
      delete state.selectedIds[action.payload];
    },
    archiveDialogOpened(state, action: PayloadAction<string>) {
      state.archiveDialogFor = action.payload;
    },
    archiveDialogClosed(state) {
      state.archiveDialogFor = null;
    },
  },
});

export const { skillSelected, skillDeselected, archiveDialogOpened, archiveDialogClosed } = skillsUi.actions;
export const skillsUiReducer = skillsUi.reducer;
```

Name actions as things that happened, in the past tense (`skillSelected`, `archiveDialogOpened`), not as commands.

## Preserve references

Reducers change only what changed. With Redux Toolkit's Immer, write targeted updates (`state.byId[id].selected = true`), and never rebuild a whole collection or object when one field changes. Unchanged state keeps its previous reference, which is what lets selectors and components skip work.

## Status and errors for an operation

Use a discriminated union, not a set of booleans that can contradict each other:

```ts
type ArchiveStatus =
  | { status: "idle" }
  | { status: "running"; id: string }
  | { status: "failed"; id: string; detail: string; requestId: string | null };
```

Error details reach state only through `appFailure`. See `../keel-errors/SKILL.md`. Drive the union from a thunk's `pending`, `fulfilled` and `rejected` cases in `extraReducers`, as `notesUi` does.
