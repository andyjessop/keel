import { appFailure } from "@keel/core/errors";
import { liveQuery } from "@keel/live/client";
import {
  createAsyncThunk,
  createSelector,
  createSlice,
} from "@reduxjs/toolkit";
import { z } from "zod";

import { api } from "../../../api.ts";
import type { AppRouterState } from "../../../router.ts";

const noteSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  updatedAt: z.string(),
});
const noteListSchema = z.object({ items: z.array(noteSchema) });
export type Note = z.infer<typeof noteSchema>;
export interface NoteList {
  ids: string[];
  byId: Record<string, Note>;
}

export const notesApi = api.injectEndpoints({
  endpoints: (build) => ({
    liveNotes: build.query<NoteList, void>(
      liveQuery(api, "/v1/live/notes", noteListSchema, {
        transform: (body) => ({
          ids: body.items.map((note) => note.id),
          byId: Object.fromEntries(body.items.map((note) => [note.id, note])),
        }),
      }),
    ),
    archiveNote: build.mutation<undefined, { id: string }>({
      query: ({ id }) => ({
        path: `/api/notes/${encodeURIComponent(id)}/archive`,
        method: "POST",
        empty: true,
      }),
    }),
    createNote: build.mutation<Note, { title: string; body: string }>({
      query: (body) => ({
        path: "/api/notes",
        method: "POST",
        body,
        schema: noteSchema,
      }),
    }),
  }),
});

export type ArchiveStatus =
  | { status: "idle" }
  | { status: "running"; id: string }
  | { status: "failed"; id: string; detail: string; requestId: string | null };

export interface NotesUiState {
  archive: ArchiveStatus;
}

const initialState: NotesUiState = { archive: { status: "idle" } };

export const archiveNote = createAsyncThunk<
  void,
  string,
  { rejectValue: { detail: string; requestId: string | null } }
>("notesUi/archive", async (id, thunkApi) => {
  try {
    await thunkApi
      .dispatch(notesApi.endpoints.archiveNote.initiate({ id }))
      .unwrap();
  } catch (error) {
    return thunkApi.rejectWithValue(
      appFailure(error, "The note could not be archived."),
    );
  }
});

const notesUi = createSlice({
  name: "notesUi",
  initialState,
  reducers: {
    archiveErrorDismissed(state) {
      state.archive = { status: "idle" };
    },
  },
  extraReducers: (builder) => {
    builder.addCase(archiveNote.pending, (state, action) => {
      state.archive = { status: "running", id: action.meta.arg };
    });
    builder.addCase(archiveNote.fulfilled, (state) => {
      state.archive = { status: "idle" };
    });
    builder.addCase(archiveNote.rejected, (state, action) => {
      state.archive = {
        status: "failed",
        id: action.meta.arg,
        detail: action.payload?.detail ?? "The note could not be archived.",
        requestId: action.payload?.requestId ?? null,
      };
    });
  },
});

export const { archiveErrorDismissed } = notesUi.actions;
export const notesUiReducer = notesUi.reducer;

type NotesState = Parameters<
  ReturnType<typeof notesApi.endpoints.liveNotes.select>
>[0] & {
  notesUi: NotesUiState;
  router: AppRouterState;
};

const EMPTY_IDS: string[] = [];
const selectNoteList = notesApi.endpoints.liveNotes.select();

const selectSort = (state: NotesState): "updated" | "title" => {
  const current = state.router.current;
  return current?.name === "notes" ? current.query.sort : "updated";
};

/** Note ids in the order the route's `sort` query asks for. Memoised: it sorts. */
export const selectNoteIds = createSelector(
  [(state: NotesState) => selectNoteList(state).data, selectSort],
  (list, sort): string[] => {
    if (list === undefined) {
      return EMPTY_IDS;
    }
    const key = (id: string): string =>
      sort === "title"
        ? (list.byId[id]?.title ?? "")
        : (list.byId[id]?.updatedAt ?? "");
    const ids = [...list.ids].sort((a, b) => key(a).localeCompare(key(b)));
    return sort === "updated" ? ids.reverse() : ids;
  },
);

export const selectNoteTitle = (
  state: NotesState,
  id: string,
): string | undefined => selectNoteList(state).data?.byId[id]?.title;

export const selectNoteBody = (
  state: NotesState,
  id: string,
): string | undefined => selectNoteList(state).data?.byId[id]?.body;

export const selectNoteUpdatedAt = (
  state: NotesState,
  id: string,
): string | undefined => selectNoteList(state).data?.byId[id]?.updatedAt;

export const selectIsArchiving = (state: NotesState, id: string): boolean =>
  state.notesUi.archive.status === "running" && state.notesUi.archive.id === id;

export const selectArchiveError = (state: NotesState): string | null =>
  state.notesUi.archive.status === "failed"
    ? state.notesUi.archive.detail
    : null;
