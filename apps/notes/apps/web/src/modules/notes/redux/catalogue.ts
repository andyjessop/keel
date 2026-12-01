import { appFailure } from "@keel/core/errors";
import { newCommandId } from "@keel/core/http";
import {
  type CreateReceipt,
  createReceipt,
  type NoteListItem,
  type NotePage,
  notePage,
  type Receipt,
  receipt,
  type Snapshot,
  snapshot,
} from "@keel-notes/contracts/notes";
import {
  createAsyncThunk,
  createSelector,
  createSlice,
} from "@reduxjs/toolkit";

import { api } from "../../../api.ts";
import type { AppRouterState } from "../../../router.ts";
import { signedOut } from "../../session/public.ts";

/** The notes the list has loaded so far, in the server's order, and where the next page starts. */
export interface NoteList {
  ids: string[];
  byId: Record<string, NoteListItem>;
  nextCursor: string | null;
}

/** The first page has no cursor. A later page names the cursor the previous page ended with. */
export interface ListNotesArg {
  cursor?: string;
}

export const notesApi = api.injectEndpoints({
  endpoints: (build) => ({
    listNotes: build.query<NoteList, ListNotesArg | undefined>({
      query: (arg) => ({
        path: "/api/notes",
        params: { cursor: arg?.cursor },
        schema: notePage,
      }),
      transformResponse: (page: NotePage): NoteList => ({
        ids: page.items.map((item) => item.id),
        byId: Object.fromEntries(page.items.map((item) => [item.id, item])),
        nextCursor: page.nextCursor,
      }),
      // Every page lands in one cache entry, so the list is a single value to select.
      serializeQueryArgs: ({ endpointName }) => endpointName,
      forceRefetch: ({ currentArg, previousArg }) =>
        currentArg?.cursor !== previousArg?.cursor,
      merge: (current, incoming, { arg }) => {
        if (arg?.cursor === undefined) {
          // The first page replaces whatever was loaded before it.
          return incoming;
        }
        for (const id of incoming.ids) {
          if (current.byId[id] === undefined) {
            current.ids.push(id);
          }
          const item = incoming.byId[id];
          if (item !== undefined) {
            current.byId[id] = item;
          }
        }
        current.nextCursor = incoming.nextCursor;
        return undefined;
      },
    }),
    getNote: build.query<Snapshot, { noteId: string }>({
      query: ({ noteId }) => ({
        path: `/api/notes/${encodeURIComponent(noteId)}`,
        schema: snapshot,
      }),
      providesTags: (_result, _error, { noteId }) => [
        { type: "Note", id: noteId },
      ],
    }),
    createNote: build.mutation<
      CreateReceipt,
      { title: string; body: string; commandId: string }
    >({
      query: ({ commandId, ...body }) => ({
        path: "/api/notes",
        method: "POST",
        body,
        commandId,
        schema: createReceipt,
      }),
      async onQueryStarted(_arg, { dispatch, getState, queryFulfilled }) {
        try {
          await queryFulfilled;
        } catch {
          return;
        }
        // A list that is already loaded is now missing the new note, so load its first page again.
        if (
          notesApi.endpoints.listNotes.select(undefined)(
            getState() as NotesState,
          ).data !== undefined
        ) {
          void dispatch(
            notesApi.endpoints.listNotes.initiate(undefined, {
              forceRefetch: true,
              subscribe: false,
            }),
          );
        }
      },
    }),
    archiveNote: build.mutation<
      Receipt,
      { id: string; expectedRevision: number; commandId: string }
    >({
      query: ({ id, expectedRevision, commandId }) => ({
        path: `/api/notes/${encodeURIComponent(id)}/archive`,
        method: "POST",
        body: { expectedRevision },
        commandId,
        schema: receipt,
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: "Note", id }],
    }),
  }),
});

export type ArchiveStatus =
  | { status: "idle" }
  | { status: "running"; id: string }
  | { status: "failed"; id: string; detail: string; requestId: string | null };

export type LoadMoreStatus =
  | { status: "idle" }
  | { status: "running" }
  | { status: "failed"; detail: string };

export interface NotesUiState {
  archive: ArchiveStatus;
  loadMore: LoadMoreStatus;
}

const initialState: NotesUiState = {
  archive: { status: "idle" },
  loadMore: { status: "idle" },
};

type NotesState = Parameters<
  ReturnType<typeof notesApi.endpoints.listNotes.select>
>[0] & {
  notesUi: NotesUiState;
  router: AppRouterState;
};

const selectNoteList = notesApi.endpoints.listNotes.select(undefined);

/**
 * Archives a note from the list. The request names the revision the list
 * showed, so the server refuses it if the note has changed since.
 */
export const archiveNote = createAsyncThunk<
  void,
  string,
  {
    state: NotesState;
    rejectValue: { detail: string; requestId: string | null };
  }
>("notesUi/archive", async (id, thunkApi) => {
  const expectedRevision = selectNoteList(thunkApi.getState()).data?.byId[id]
    ?.revision;
  if (expectedRevision === undefined) {
    return thunkApi.rejectWithValue(
      appFailure(null, "The note could not be archived."),
    );
  }
  try {
    await thunkApi
      .dispatch(
        notesApi.endpoints.archiveNote.initiate({
          id,
          expectedRevision,
          commandId: newCommandId(),
        }),
      )
      .unwrap();
  } catch (error) {
    return thunkApi.rejectWithValue(
      appFailure(error, "The note could not be archived."),
    );
  }
  // Archived notes are left out of the list, so drop it from what is loaded.
  thunkApi.dispatch(
    notesApi.util.updateQueryData("listNotes", undefined, (list) => {
      list.ids = list.ids.filter((noteId) => noteId !== id);
      delete list.byId[id];
    }),
  );
});

/** Loads the page after the last one the list has. */
export const loadMoreNotes = createAsyncThunk<
  void,
  void,
  { state: NotesState; rejectValue: { detail: string } }
>("notesUi/loadMore", async (_arg, thunkApi) => {
  const cursor = selectNoteList(thunkApi.getState()).data?.nextCursor;
  if (cursor === null || cursor === undefined) {
    return;
  }
  try {
    await thunkApi
      .dispatch(
        notesApi.endpoints.listNotes.initiate(
          { cursor },
          { forceRefetch: true, subscribe: false },
        ),
      )
      .unwrap();
  } catch (error) {
    return thunkApi.rejectWithValue({
      detail: appFailure(error, "More notes could not be loaded.").detail,
    });
  }
});

const notesUi = createSlice({
  name: "notesUi",
  initialState,
  reducers: {
    archiveErrorDismissed(state) {
      state.archive = { status: "idle" };
    },
    loadMoreErrorDismissed(state) {
      state.loadMore = { status: "idle" };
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
    builder.addCase(loadMoreNotes.pending, (state) => {
      state.loadMore = { status: "running" };
    });
    builder.addCase(loadMoreNotes.fulfilled, (state) => {
      state.loadMore = { status: "idle" };
    });
    builder.addCase(loadMoreNotes.rejected, (state, action) => {
      state.loadMore = {
        status: "failed",
        detail: action.payload?.detail ?? "More notes could not be loaded.",
      };
    });
    // Nothing the UI remembers about one person's notes may outlive their session.
    builder.addCase(signedOut, () => initialState);
  },
});

export const { archiveErrorDismissed, loadMoreErrorDismissed } =
  notesUi.actions;
export const notesUiReducer = notesUi.reducer;

const EMPTY_IDS: string[] = [];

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

export const selectNoteUpdatedAt = (
  state: NotesState,
  id: string,
): string | undefined => selectNoteList(state).data?.byId[id]?.updatedAt;

/** True when the server has more notes after the last page loaded. */
export const selectHasMoreNotes = (state: NotesState): boolean =>
  (selectNoteList(state).data?.nextCursor ?? null) !== null;

export const selectIsLoadingMore = (state: NotesState): boolean =>
  state.notesUi.loadMore.status === "running";

export const selectLoadMoreError = (state: NotesState): string | null =>
  state.notesUi.loadMore.status === "failed"
    ? state.notesUi.loadMore.detail
    : null;

export const selectIsArchiving = (state: NotesState, id: string): boolean =>
  state.notesUi.archive.status === "running" && state.notesUi.archive.id === id;

export const selectArchiveError = (state: NotesState): string | null =>
  state.notesUi.archive.status === "failed"
    ? state.notesUi.archive.detail
    : null;

type DetailState = Parameters<
  ReturnType<typeof notesApi.endpoints.getNote.select>
>[0];

const detailSelectors = new Map<
  string,
  ReturnType<typeof notesApi.endpoints.getNote.select>
>();

function selectDetail(state: DetailState, id: string): Snapshot | undefined {
  let selector = detailSelectors.get(id);
  if (selector === undefined) {
    selector = notesApi.endpoints.getNote.select({ noteId: id });
    detailSelectors.set(id, selector);
  }
  return selector(state).data;
}

/** The title, body and archived flag of the note a detail page shows, from its own lookup. */
export const selectOpenNoteTitle = (
  state: DetailState,
  id: string,
): string | undefined => selectDetail(state, id)?.note.title;

export const selectOpenNoteBody = (
  state: DetailState,
  id: string,
): string | undefined => selectDetail(state, id)?.note.body;

export const selectOpenNoteArchived = (
  state: DetailState,
  id: string,
): boolean => selectDetail(state, id)?.note.archived ?? false;
