import { appFailure, isRequestError } from "@keel/core/errors";
import {
  type ActivityItem,
  type ActivityList,
  activityList,
} from "@keel-notes/contracts/activity";
import { createListenerMiddleware, type Middleware } from "@reduxjs/toolkit";
import type { QueryCacheKey } from "@reduxjs/toolkit/query";
import { api } from "../../../api.ts";
import { copy } from "../../../copy.ts";
import type { AppRootState } from "../../../store.ts";
import { attachmentsChanged } from "../../attachments/public.ts";
import {
  notebookAccessLost,
  selectResolvedNotebookId,
  verifyNotebookAccess,
} from "../../notebooks/public.ts";
import { selectLatestEvent } from "./catalogue.ts";

/** The cache key of one notebook's activity. Written once so the code that clears an entry uses it too. */
export const activityKey = (notebookId: string): string =>
  `listActivity:${notebookId}`;

export const activityApi = api.injectEndpoints({
  endpoints: (build) => ({
    listActivity: build.query<ActivityList, { notebookId: string }>({
      query: ({ notebookId }) => ({
        path: `/api/notebooks/${encodeURIComponent(notebookId)}/activity`,
        schema: activityList,
      }),
      serializeQueryArgs: ({ queryArgs }) => activityKey(queryArgs.notebookId),
    }),
  }),
});

const { listActivity } = activityApi.endpoints;

type ActivityState = Parameters<ReturnType<typeof listActivity.select>>[0] &
  Parameters<typeof selectResolvedNotebookId>[0] &
  Parameters<typeof selectLatestEvent>[0];

const selectors = new Map<string, ReturnType<typeof listActivity.select>>();

/** The activity of the notebook that is open, from its own lookup. */
function selectOpenActivity(state: ActivityState) {
  const notebookId = selectResolvedNotebookId(state);
  if (notebookId === undefined) {
    return undefined;
  }
  let selector = selectors.get(notebookId);
  if (selector === undefined) {
    selector = listActivity.select({ notebookId });
    selectors.set(notebookId, selector);
  }
  return selector(state);
}

const NO_IDS: string[] = [];

/** The event ids of the open notebook's activity, newest first, as the server sent them. */
export const selectActivityIds = (state: ActivityState): string[] =>
  selectOpenActivity(state)?.data?.items.map((item) => item.eventId) ?? NO_IDS;

export const selectActivityItem = (
  state: ActivityState,
  eventId: string,
): ActivityItem | undefined =>
  selectOpenActivity(state)?.data?.items.find(
    (item) => item.eventId === eventId,
  );

export type ActivityStatus = "loading" | "ready" | "failed";

export const selectActivityStatus = (state: ActivityState): ActivityStatus => {
  const result = selectOpenActivity(state);
  if (result?.data !== undefined) {
    return "ready";
  }
  return result?.isError ? "failed" : "loading";
};

/** What to tell the user when the activity could not be loaded. */
export const selectActivityError = (state: ActivityState): string | null => {
  const result = selectOpenActivity(state);
  return result?.data === undefined && result?.isError
    ? appFailure(result.error, copy.notes.activity.loadFailed).detail
    : null;
};

/**
 * How long to wait before asking again for an event the activity does not
 * list yet. The activity is written by the queue consumer, which can be a
 * moment behind the live connection (the fast path sends the notebook's new
 * revision before the event has been applied), so the first answer can lack
 * the line for the event the page was just told about. A handful of short
 * waits closes that gap, and a notebook that stays behind is simply shown as
 * it is: the next event asks again.
 */
export const ACTIVITY_RETRY_DELAYS_MS: readonly number[] = [
  300, 700, 1_500, 3_000, 6_000,
];

/**
 * What the notes module does to keep a notebook's activity current.
 *
 * - It loads the activity of the notebook that is open, and follows the open
 *   notebook as the state changes, as the member list does.
 * - When the live connection delivers a new public event, it asks for the
 *   activity again, and keeps asking, with the delays above, until the list
 *   holds the line for that event's id.
 * - A 404 may mean the notebook stopped being the person's, so it asks the
 *   notebooks module to check; once access is confirmed lost, the activity
 *   goes with the rest of what the notebook showed.
 */
export function createActivityMiddleware(): Middleware {
  const listeners = createListenerMiddleware();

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
          listActivity.initiate({ notebookId }),
        );
        held = { notebookId, unsubscribe: () => subscription.unsubscribe() };
      }
    },
  });

  const latestId = (state: AppRootState): string | undefined =>
    selectLatestEvent(state)?.id;
  listeners.startListening({
    predicate: (_action, current, original) => {
      const now = latestId(current as AppRootState);
      return now !== undefined && now !== latestId(original as AppRootState);
    },
    effect: async (_action, listenerApi) => {
      // A newer event makes an older one's retries pointless.
      listenerApi.cancelActiveListeners();
      const eventId = latestId(listenerApi.getState() as AppRootState);
      const notebookId = selectResolvedNotebookId(
        listenerApi.getState() as AppRootState,
      );
      if (eventId === undefined || notebookId === undefined) {
        return;
      }
      const waits = [0, ...ACTIVITY_RETRY_DELAYS_MS];
      for (const wait of waits) {
        if (wait > 0) {
          await listenerApi.delay(wait);
        }
        const loaded = await listenerApi.dispatch(
          listActivity.initiate(
            { notebookId },
            { forceRefetch: true, subscribe: false },
          ),
        );
        if (loaded.data?.items.some((item) => item.eventId === eventId)) {
          return;
        }
        if (loaded.error !== undefined) {
          // The failure shows in the panel's own state; a retry loop would only repeat it.
          return;
        }
      }
    },
  });

  // A file attached to a note makes that note's attachment list out of date.
  const attachedTo = (
    state: AppRootState,
  ): { id: string; noteId: string } | undefined => {
    const event = selectLatestEvent(state);
    return event?.type === "dev.keel.notes.attachment.added.v1"
      ? { id: event.id, noteId: event.subject }
      : undefined;
  };
  listeners.startListening({
    predicate: (_action, current, original) => {
      const now = attachedTo(current as AppRootState);
      return (
        now !== undefined && now.id !== attachedTo(original as AppRootState)?.id
      );
    },
    effect: (_action, listenerApi) => {
      const added = attachedTo(listenerApi.getState() as AppRootState);
      if (added !== undefined) {
        listenerApi.dispatch(attachmentsChanged(added.noteId));
      }
    },
  });

  listeners.startListening({
    matcher: listActivity.matchRejected,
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

  listeners.startListening({
    actionCreator: notebookAccessLost,
    effect: ({ payload }, listenerApi) => {
      listenerApi.dispatch(
        activityApi.internalActions.removeQueryResult({
          queryCacheKey: activityKey(payload.notebookId) as QueryCacheKey,
        }),
      );
    },
  });

  return listeners.middleware;
}
