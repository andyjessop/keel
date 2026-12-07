import {
  appFailure,
  isOutcomeUncertain,
  isRequestError,
} from "@keel/core/errors";
import { newCommandId } from "@keel/core/http";
import { defineForm, type FormState } from "@keel/form";
import {
  createAsyncThunk,
  createListenerMiddleware,
  createSlice,
  type Middleware,
  type PayloadAction,
} from "@reduxjs/toolkit";
import type { QueryCacheKey } from "@reduxjs/toolkit/query";

import type { AppDispatch, AppRootState } from "../../../store.ts";
import { signedOut } from "../../session/public.ts";
import { notebookAccessLost, verifyNotebookAccess } from "./access.ts";
import {
  notebooksApi,
  selectCanManageMembers,
  selectMemberRole,
  selectMembersRevision,
  selectResolvedNotebookId,
} from "./catalogue.ts";

export interface ShareValues {
  email: string;
}

/**
 * Where adding someone stands. One press of "Add" is one intent, with one
 * command identity, the notebook and the members revision it was made against.
 *
 * - `idle`: nothing has been sent for the address as it is now.
 * - `saving`: the request is out under `commandId`.
 * - `uncertain`: it was sent but no usable answer came back, so they may
 *   already have been added. Adding again replays `commandId` and the same
 *   revision, so the server answers with the original receipt.
 *
 * Editing the address ends the intent, and so does a definite refusal.
 */
export type ShareSave =
  | { status: "idle" }
  | { status: "saving"; commandId: string }
  | {
      status: "uncertain";
      commandId: string;
      notebookId: string;
      expectedRevision: number;
      email: string;
    };

const SHARE_UNCERTAIN =
  "We couldn't confirm that they were added. Retry to add them without a conflict.";
const SHARE_FAILED = "They could not be added to this notebook.";
const SHARE_NOT_LOADED =
  "The member list hasn't loaded yet. Try again in a moment.";
const SHARE_INVALID = "Enter the email address they signed up with.";

const EMAIL_SHAPE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** What to tell the user about an add that failed. */
function shareFailure(error: unknown): string {
  if (isOutcomeUncertain(error)) {
    return appFailure(error, SHARE_UNCERTAIN).detail;
  }
  if (isRequestError(error) && error.code === "invalid_request") {
    // The server describes invalid input in terms of fields, for developers.
    return appFailure({ ...error, detail: "" }, SHARE_INVALID).detail;
  }
  return appFailure(error, SHARE_FAILED).detail;
}

export const shareForm = defineForm<ShareValues>({
  name: "shareForm",
  initialValues: { email: "" },
  validateOn: ["blur", "submit"],
  fields: {
    email: (value) =>
      EMAIL_SHAPE.test(value.trim()) ? undefined : SHARE_INVALID,
  },
  onSubmit: async ({ values, dispatch, rootState }) => {
    const appDispatch = dispatch as AppDispatch;
    const state = rootState as AppRootState;
    const notebookId = selectResolvedNotebookId(state);
    const revision = selectMembersRevision(state);
    if (notebookId === undefined || revision === null) {
      return { submitError: SHARE_NOT_LOADED };
    }
    const email = values.email.trim();
    const previous = state.sharing.add;
    // Pressing Add again after an uncertain outcome is the same intent, so it
    // keeps its identity and the revision it was made against.
    const retry =
      previous.status === "uncertain" &&
      previous.notebookId === notebookId &&
      previous.email === email
        ? previous
        : null;
    const commandId = retry?.commandId ?? newCommandId();
    const expectedRevision = retry?.expectedRevision ?? revision;
    appDispatch(addStarted({ commandId }));
    appDispatch(shareForm.actions.setReadOnly(true));
    try {
      await appDispatch(
        notebooksApi.endpoints.addMember.initiate({
          notebookId,
          email,
          expectedRevision,
          commandId,
        }),
      ).unwrap();
      appDispatch(addEnded());
    } catch (error) {
      if (isOutcomeUncertain(error)) {
        appDispatch(
          addUncertain({
            commandId,
            notebookId,
            expectedRevision,
            email,
          }),
        );
      } else {
        appDispatch(addEnded());
      }
      return { submitError: shareFailure(error) };
    } finally {
      appDispatch(shareForm.actions.setReadOnly(false));
    }
    return undefined;
  },
});

export const shareFormTarget = shareForm.target(
  (state: { shareForm: FormState<ShareValues> }) => state.shareForm,
);

/**
 * Where a removal stands. Like an archive, one press is one intent with one
 * command identity and the revision the member list showed. An uncertain one
 * is replayed unchanged by pressing Remove for the same person again.
 */
export type RemoveStatus =
  | { status: "idle" }
  | {
      status: "running";
      userId: string;
      notebookId: string;
      commandId: string;
      expectedRevision: number | null;
    }
  | {
      status: "uncertain";
      userId: string;
      notebookId: string;
      commandId: string;
      expectedRevision: number;
      detail: string;
    }
  | { status: "failed"; userId: string; detail: string };

export interface SharingState {
  add: ShareSave;
  remove: RemoveStatus;
}

const initialState: SharingState = {
  add: { status: "idle" },
  remove: { status: "idle" },
};

const REMOVE_FAILED = "They could not be removed from this notebook.";
const REMOVE_UNCERTAIN =
  "We couldn't confirm that they were removed. Retry remove to finish it without a conflict.";

type SharingRoot = AppRootState;

/**
 * Removes a member. The request names the revision the member list showed, so
 * the server refuses it if membership has changed since. Removing the same
 * person after an uncertain attempt keeps that command identity and revision.
 */
export const removeMember = createAsyncThunk<
  void,
  string,
  {
    state: SharingRoot;
    pendingMeta: {
      notebookId: string | null;
      commandId: string;
      expectedRevision: number | null;
    };
    rejectValue: {
      detail: string;
      requestId: string | null;
      uncertain: boolean;
    };
  }
>(
  "sharing/remove",
  async (userId, thunkApi) => {
    const current = thunkApi.getState().sharing.remove;
    if (
      current.status !== "running" ||
      current.expectedRevision === null ||
      current.notebookId === ""
    ) {
      return thunkApi.rejectWithValue({
        ...appFailure(null, REMOVE_FAILED),
        uncertain: false,
      });
    }
    try {
      await thunkApi
        .dispatch(
          notebooksApi.endpoints.removeMember.initiate({
            notebookId: current.notebookId,
            userId,
            expectedRevision: current.expectedRevision,
            commandId: current.commandId,
          }),
        )
        .unwrap();
    } catch (error) {
      return thunkApi.rejectWithValue({
        ...appFailure(
          error,
          isOutcomeUncertain(error) ? REMOVE_UNCERTAIN : REMOVE_FAILED,
        ),
        uncertain: isOutcomeUncertain(error),
      });
    }
  },
  {
    // A second press while the request is out sends nothing.
    condition: (_userId, { getState }) =>
      getState().sharing.remove.status !== "running",
    // The intent is decided before anything is sent, from state alone.
    getPendingMeta: ({ arg: userId }, { getState }) => {
      const state = getState();
      const previous = state.sharing.remove;
      if (previous.status === "uncertain" && previous.userId === userId) {
        return {
          notebookId: previous.notebookId,
          commandId: previous.commandId,
          expectedRevision: previous.expectedRevision,
        };
      }
      return {
        notebookId: selectResolvedNotebookId(state) ?? null,
        commandId: newCommandId(),
        expectedRevision: selectMembersRevision(state),
      };
    },
  },
);

const sharing = createSlice({
  name: "sharing",
  initialState,
  reducers: {
    addStarted: (state, action: PayloadAction<{ commandId: string }>): void => {
      state.add = { status: "saving", commandId: action.payload.commandId };
    },
    addUncertain: (
      state,
      action: PayloadAction<{
        commandId: string;
        notebookId: string;
        expectedRevision: number;
        email: string;
      }>,
    ): void => {
      state.add = { status: "uncertain", ...action.payload };
    },
    addEnded: (state): void => {
      state.add = { status: "idle" };
    },
    removeErrorDismissed: (state): void => {
      state.remove = { status: "idle" };
    },
  },
  extraReducers: (builder) => {
    builder.addCase(removeMember.pending, (state, action) => {
      state.remove = {
        status: "running",
        userId: action.meta.arg,
        notebookId: action.meta.notebookId ?? "",
        commandId: action.meta.commandId,
        expectedRevision: action.meta.expectedRevision,
      };
    });
    builder.addCase(removeMember.fulfilled, (state) => {
      state.remove = { status: "idle" };
    });
    builder.addCase(removeMember.rejected, (state, action) => {
      const running = state.remove;
      const detail = action.payload?.detail ?? REMOVE_FAILED;
      state.remove =
        action.payload?.uncertain &&
        running.status === "running" &&
        running.expectedRevision !== null
          ? {
              status: "uncertain",
              userId: action.meta.arg,
              notebookId: running.notebookId,
              commandId: running.commandId,
              expectedRevision: running.expectedRevision,
              detail,
            }
          : { status: "failed", userId: action.meta.arg, detail };
    });
    builder.addCase(signedOut, () => initialState);
    // A new decision needs a new identity, so any change to the address ends the
    // intent. While a request is out the form ignores changes.
    builder.addMatcher(
      (action) =>
        shareForm.actions.fieldChanged.match(action) ||
        shareForm.actions.setValue.match(action) ||
        shareForm.actions.patchValues.match(action) ||
        shareForm.actions.replaceValues.match(action),
      (state) => {
        if (state.add.status !== "saving") {
          state.add = { status: "idle" };
        }
      },
    );
    builder.addMatcher(shareForm.actions.reset.match, (state) => {
      state.add = { status: "idle" };
    });
  },
});

const { addStarted, addUncertain, addEnded } = sharing.actions;
export const { removeErrorDismissed } = sharing.actions;
export const sharingReducer = sharing.reducer;

type SharingView = { sharing: SharingState };

/** True when the last add may have gone through, so "Retry" is offered. */
export const selectCanRetryShare = (state: SharingView): boolean =>
  state.sharing.add.status === "uncertain";

export const selectIsRemoving = (state: SharingView, userId: string): boolean =>
  state.sharing.remove.status === "running" &&
  state.sharing.remove.userId === userId;

export const selectRemoveError = (state: SharingView): string | null => {
  const remove = state.sharing.remove;
  return remove.status === "failed" || remove.status === "uncertain"
    ? remove.detail
    : null;
};

/** The person whose removal may or may not have happened, so "Retry remove" is offered. */
export const selectUncertainRemoveId = (state: SharingView): string | null =>
  state.sharing.remove.status === "uncertain"
    ? state.sharing.remove.userId
    : null;

/** An owner can remove anyone but the owner; nobody else can remove anyone. */
export const selectCanRemoveMember = (
  state: Parameters<typeof selectCanManageMembers>[0],
  userId: string,
): boolean =>
  selectCanManageMembers(state) && selectMemberRole(state, userId) === "member";

export function createSharingMiddleware(): Middleware {
  const listeners = createListenerMiddleware();
  // A person added: the address is spent.
  listeners.startListening({
    predicate: (action) => shareForm.actions.submissionSucceeded.match(action),
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(shareForm.actions.reset());
    },
  });
  // A draft belongs to the person who wrote it.
  listeners.startListening({
    actionCreator: signedOut,
    effect: (_action, listenerApi) => {
      listenerApi.dispatch(shareForm.actions.reset());
    },
  });

  // Keep the member list of the notebook that is open loaded and fresh. Its id
  // is known only once the notebook list says which notebook is mine, so this
  // follows the state rather than the route alone.
  let held: { notebookId: string; unsubscribe: () => void } | undefined;
  const wanted = (state: AppRootState): string | undefined =>
    state.router.current?.name === "notes"
      ? selectResolvedNotebookId(state)
      : undefined;
  listeners.startListening({
    predicate: (_action, current, original) =>
      wanted(current as AppRootState) !== wanted(original as AppRootState),
    effect: (_action, listenerApi) => {
      const notebookId = wanted(listenerApi.getState() as AppRootState);
      if (held?.notebookId === notebookId) {
        return;
      }
      held?.unsubscribe();
      held = undefined;
      if (notebookId !== undefined) {
        const subscription = listenerApi.dispatch(
          notebooksApi.endpoints.listMembers.initiate({ notebookId }),
        );
        held = { notebookId, unsubscribe: () => subscription.unsubscribe() };
      }
    },
  });

  // Once access to a notebook is confirmed lost, who belongs to it goes too:
  // the names and roles were the notebook's to show, not the person's to keep.
  listeners.startListening({
    actionCreator: notebookAccessLost,
    effect: ({ payload }, listenerApi) => {
      listenerApi.dispatch(
        notebooksApi.internalActions.removeQueryResult({
          queryCacheKey: `listMembers:${payload.notebookId}` as QueryCacheKey,
        }),
      );
    },
  });

  // A 404 about a notebook's members may mean it isn't mine any more.
  listeners.startListening({
    matcher: notebooksApi.endpoints.listMembers.matchRejected,
    effect: (action, listenerApi) => {
      if (isRequestError(action.payload) && action.payload.status === 404) {
        void listenerApi.dispatch(
          verifyNotebookAccess(
            action.meta.arg.originalArgs.notebookId,
          ) as never,
        );
      }
    },
  });
  return listeners.middleware;
}
