import { createAction, createAsyncThunk, createSlice } from "@reduxjs/toolkit";

import { router } from "../../../router.ts";
import { signedOut } from "../../session/public.ts";
import { notebooksApi, selectSelectedNotebookId } from "./catalogue.ts";

/** What the person is told when a notebook they had open stops being theirs. */
const LOST_COPY =
  "You no longer have access to that notebook. You're back in your own notes.";

/**
 * The person no longer belongs to this notebook, as the server has just
 * confirmed. Other modules listen for it to drop whatever they cached from it.
 */
export const notebookAccessLost = createAction<{ notebookId: string }>(
  "notebookAccess/lost",
);

interface AccessState {
  /** What to announce, or null. */
  notice: string | null;
  /** The notebooks being checked right now, so one loss isn't checked twice at once. */
  verifying: string[];
}

const initialState: AccessState = { notice: null, verifying: [] };

type AccessRoot = Parameters<
  ReturnType<typeof notebooksApi.endpoints.listNotebooks.select>
>[0] &
  Parameters<typeof selectSelectedNotebookId>[0] & {
    notebookAccess: AccessState;
  };

/**
 * A request about a notebook was answered 404, which the server also says for
 * a notebook that is not yours any more. A 404 alone can't tell, so ask for
 * the list of notebooks I belong to. If this one has gone from it, return to
 * my own notebook and announce it; if the list can't be loaded, say nothing,
 * because a failed check proves nothing about access.
 */
export const verifyNotebookAccess = createAsyncThunk<
  void,
  string,
  { state: AccessRoot }
>(
  "notebookAccess/verify",
  async (notebookId, thunkApi) => {
    const loaded = await thunkApi.dispatch(
      notebooksApi.endpoints.listNotebooks.initiate(undefined, {
        forceRefetch: true,
        subscribe: false,
      }),
    );
    // A list that could not be loaded proves nothing about access.
    if (
      loaded.data === undefined ||
      loaded.data.byId[notebookId] !== undefined
    ) {
      return;
    }
    // Leave first, so nothing that is open keeps asking for what has gone.
    if (selectSelectedNotebookId(thunkApi.getState()) === notebookId) {
      await thunkApi.dispatch(router.replace("notes"));
    }
    thunkApi.dispatch(notebookAccessLost({ notebookId }));
  },
  {
    condition: (notebookId, { getState }) =>
      !getState().notebookAccess.verifying.includes(notebookId),
  },
);

const notebookAccess = createSlice({
  name: "notebookAccess",
  initialState,
  reducers: {
    noticeDismissed(state) {
      state.notice = null;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(verifyNotebookAccess.pending, (state, action) => {
      state.verifying.push(action.meta.arg);
    });
    builder.addCase(notebookAccessLost, (state) => {
      state.notice = LOST_COPY;
    });
    // Nothing the app remembers about one person's notebooks may outlive their session.
    builder.addCase(signedOut, () => initialState);
    builder.addMatcher(
      (action) =>
        verifyNotebookAccess.fulfilled.match(action) ||
        verifyNotebookAccess.rejected.match(action),
      (state, action) => {
        const arg = (action as { meta: { arg: string } }).meta.arg;
        state.verifying = state.verifying.filter((id) => id !== arg);
      },
    );
  },
});

export const { noticeDismissed } = notebookAccess.actions;
export const notebookAccessReducer = notebookAccess.reducer;

export const selectAccessNotice = (state: {
  notebookAccess: AccessState;
}): string | null => state.notebookAccess.notice;
