import { appFailure, isOutcomeUncertain } from "@keel/core/errors";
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
import { selectSelectedNotebookId } from "../../notebooks/public.ts";
import { signedOut } from "../../session/public.ts";

/** The notes the list has loaded so far, in the server's order, and where the next page starts. */
export interface NoteList {
  ids: string[];
  byId: Record<string, NoteListItem>;
  nextCursor: string | null;
}

/**
 * Which notebook's notes, and where the page starts. A list with no notebook
 * is the person's own personal notebook. The first page has no cursor. A later
 * page names the cursor the previous page ended with.
 */
export interface ListNotesArg {
  notebookId?: string;
  cursor?: string;
}

/**
 * The cache key of a notebook's list. Every page of one notebook lands in one
 * entry, and each notebook has its own, so switching notebooks never mixes
 * their notes. Written once so the code that clears an entry uses the same key.
 */
export const listNotesKey = (notebookId: string | undefined): string =>
  `listNotes:${notebookId ?? ""}`;
/** The cache key of one note's detail. */
export const noteKey = (noteId: string): string => `getNote:${noteId}`;

export const notesApi = api.injectEndpoints({
  endpoints: (build) => ({
    listNotes: build.query<NoteList, ListNotesArg | undefined>({
      query: (arg) => ({
        path:
          arg?.notebookId === undefined
            ? "/api/notes"
            : `/api/notebooks/${encodeURIComponent(arg.notebookId)}/notes`,
        params: { cursor: arg?.cursor },
        schema: notePage,
      }),
      transformResponse: (page: NotePage): NoteList => ({
        ids: page.items.map((item) => item.id),
        byId: Object.fromEntries(page.items.map((item) => [item.id, item])),
        nextCursor: page.nextCursor,
      }),
      // Every page of a notebook lands in one cache entry, so its list is a single value to select.
      serializeQueryArgs: ({ queryArgs }) =>
        listNotesKey(queryArgs?.notebookId),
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
      serializeQueryArgs: ({ queryArgs }) => noteKey(queryArgs.noteId),
      providesTags: (_result, _error, { noteId }) => [
        { type: "Note", id: noteId },
      ],
    }),
    createNote: build.mutation<
      CreateReceipt,
      {
        title: string;
        body: string;
        commandId: string;
        /** Left out, the note goes into the person's own notebook. */
        notebookId?: string;
      }
    >({
      query: ({ commandId, notebookId, ...body }) => ({
        path:
          notebookId === undefined
            ? "/api/notes"
            : `/api/notebooks/${encodeURIComponent(notebookId)}/notes`,
        method: "POST",
        body,
        commandId,
        schema: createReceipt,
      }),
      async onQueryStarted(
        { notebookId },
        { dispatch, getState, queryFulfilled },
      ) {
        try {
          await queryFulfilled;
        } catch {
          return;
        }
        // A list that is already loaded is now missing the new note, so load its first page again.
        const arg = { notebookId };
        if (
          notesApi.endpoints.listNotes.select(arg)(getState() as NotesState)
            .data !== undefined
        ) {
          void dispatch(
            notesApi.endpoints.listNotes.initiate(arg, {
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

/**
 * Where an archive stands. One click is one intent, with one command identity
 * and the revision the list showed when it was made.
 *
 * - `running`: the request is out under `commandId`.
 * - `uncertain`: it was sent but no usable answer came back, so the note may
 *   already be archived. Archiving the same note again replays the same
 *   `commandId` and `expectedRevision`, so the server answers with the original
 *   receipt instead of refusing the now-stale revision.
 * - `failed`: the server gave a definite refusal. The next click is a new intent.
 */
export type ArchiveStatus =
  | { status: "idle" }
  | {
      status: "running";
      id: string;
      commandId: string;
      expectedRevision: number | null;
    }
  | {
      status: "uncertain";
      id: string;
      commandId: string;
      expectedRevision: number;
      detail: string;
      requestId: string | null;
    }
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

const listSelectors = new Map<
  string,
  ReturnType<typeof notesApi.endpoints.listNotes.select>
>();

/** The list of the notebook that is open: the one the URL names, or the person's own. */
function selectNoteList(state: NotesState) {
  const notebookId = selectSelectedNotebookId(state);
  const key = listNotesKey(notebookId);
  let selector = listSelectors.get(key);
  if (selector === undefined) {
    selector = notesApi.endpoints.listNotes.select({ notebookId });
    listSelectors.set(key, selector);
  }
  return selector(state);
}

const ARCHIVE_FAILED = "The note could not be archived.";
const ARCHIVE_UNCERTAIN =
  "We couldn't confirm that the note was archived. Retry archive to finish it without a conflict.";

/**
 * Archives a note from the list. The request names the revision the list
 * showed, so the server refuses it if the note has changed since. Archiving a
 * note whose last archive was uncertain is the same intent: it keeps that
 * command identity and revision. Anything else is a new intent.
 */
export const archiveNote = createAsyncThunk<
  void,
  string,
  {
    state: NotesState;
    pendingMeta: { commandId: string; expectedRevision: number | null };
    rejectValue: {
      detail: string;
      requestId: string | null;
      uncertain: boolean;
    };
  }
>(
  "notesUi/archive",
  async (id, thunkApi) => {
    const notebookId = selectSelectedNotebookId(thunkApi.getState());
    const current = thunkApi.getState().notesUi.archive;
    if (current.status !== "running" || current.expectedRevision === null) {
      return thunkApi.rejectWithValue({
        ...appFailure(null, ARCHIVE_FAILED),
        uncertain: false,
      });
    }
    try {
      await thunkApi
        .dispatch(
          notesApi.endpoints.archiveNote.initiate({
            id,
            expectedRevision: current.expectedRevision,
            commandId: current.commandId,
          }),
        )
        .unwrap();
    } catch (error) {
      return thunkApi.rejectWithValue({
        ...appFailure(
          error,
          isOutcomeUncertain(error) ? ARCHIVE_UNCERTAIN : ARCHIVE_FAILED,
        ),
        uncertain: isOutcomeUncertain(error),
      });
    }
    // Archived notes are left out of the list, so drop it from what is loaded.
    thunkApi.dispatch(
      notesApi.util.updateQueryData("listNotes", { notebookId }, (list) => {
        list.ids = list.ids.filter((noteId) => noteId !== id);
        delete list.byId[id];
      }),
    );
  },
  {
    // A second click while the request is out sends nothing.
    condition: (_id, { getState }) =>
      getState().notesUi.archive.status !== "running",
    // The intent is decided before anything is sent, from state alone.
    getPendingMeta: ({ arg: id }, { getState }) => {
      const state = getState();
      const previous = state.notesUi.archive;
      return previous.status === "uncertain" && previous.id === id
        ? {
            commandId: previous.commandId,
            expectedRevision: previous.expectedRevision,
          }
        : {
            commandId: newCommandId(),
            expectedRevision:
              selectNoteList(state).data?.byId[id]?.revision ?? null,
          };
    },
  },
);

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
  const notebookId = selectSelectedNotebookId(thunkApi.getState());
  try {
    await thunkApi
      .dispatch(
        notesApi.endpoints.listNotes.initiate(
          { notebookId, cursor },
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
      state.archive = {
        status: "running",
        id: action.meta.arg,
        commandId: action.meta.commandId,
        expectedRevision: action.meta.expectedRevision,
      };
    });
    builder.addCase(archiveNote.fulfilled, (state) => {
      state.archive = { status: "idle" };
    });
    builder.addCase(archiveNote.rejected, (state, action) => {
      const running = state.archive;
      const detail = action.payload?.detail ?? ARCHIVE_FAILED;
      const requestId = action.payload?.requestId ?? null;
      state.archive =
        action.payload?.uncertain &&
        running.status === "running" &&
        running.expectedRevision !== null
          ? {
              status: "uncertain",
              id: action.meta.arg,
              commandId: running.commandId,
              expectedRevision: running.expectedRevision,
              detail,
              requestId,
            }
          : { status: "failed", id: action.meta.arg, detail, requestId };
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

export type NotesStatus = "loading" | "ready" | "failed";

/**
 * Whether the list page can show notes yet. The route doesn't wait for the
 * list, so the page asks. Notes already loaded stay `ready` if a later
 * refresh fails.
 */
export const selectNotesStatus = (state: NotesState): NotesStatus => {
  const result = selectNoteList(state);
  if (result.data !== undefined) {
    return "ready";
  }
  return result.isError ? "failed" : "loading";
};

/** What to tell the user when the first page of notes could not be loaded. */
export const selectNotesLoadError = (state: NotesState): string | null => {
  const result = selectNoteList(state);
  return result.data === undefined && result.isError
    ? appFailure(result.error, "The notes could not be loaded.").detail
    : null;
};

/** Asks for the first page again, for "Try again" after a failed load. */
export const reloadNotes = createAsyncThunk<void, void, { state: NotesState }>(
  "notesUi/reload",
  async (_arg, thunkApi) => {
    // A failure shows in the list's own status, so the result is not unwrapped.
    await thunkApi.dispatch(
      notesApi.endpoints.listNotes.initiate(
        { notebookId: selectSelectedNotebookId(thunkApi.getState()) },
        { forceRefetch: true, subscribe: false },
      ),
    );
  },
);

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

export const selectArchiveError = (state: NotesState): string | null => {
  const archive = state.notesUi.archive;
  return archive.status === "failed" || archive.status === "uncertain"
    ? archive.detail
    : null;
};

/** The note whose archive may or may not have happened, so "Retry archive" is offered. */
export const selectUncertainArchiveId = (state: NotesState): string | null =>
  state.notesUi.archive.status === "uncertain"
    ? state.notesUi.archive.id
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
