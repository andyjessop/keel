import { isRequestError } from "@keel/core/errors";
import {
  createListenerMiddleware,
  isAnyOf,
  type Middleware,
} from "@reduxjs/toolkit";
import type { QueryCacheKey } from "@reduxjs/toolkit/query";

import type { AppRootState } from "../../../store.ts";
import {
  notebookAccessLost,
  selectSelectedNotebookId,
  verifyNotebookAccess,
} from "../../notebooks/public.ts";
import { listNotesKey, noteKey, notesApi } from "./catalogue.ts";

const { listNotes, getNote, createNote, archiveNote } = notesApi.endpoints;

/**
 * What the notes module does about shared notebooks coming and going.
 *
 * A 404 about a note or a notebook's notes is also what the server says when
 * the notebook has stopped being the person's, so a 404 while a shared
 * notebook is open asks the notebooks module to check. The notebook's live
 * connection says the same with a close code: 4003 (no access) arrives as a
 * 403 on the list, and 4004 as a 404. A close code is not proof either, so
 * both go through the same check. If it confirms the
 * loss, this drops what was cached from that notebook: its list, and every
 * note detail it held or that is open, so nothing of it can be read from the
 * store afterwards.
 */
export function createNotebookAccessMiddleware(): Middleware {
  const listeners = createListenerMiddleware();

  listeners.startListening({
    matcher: isAnyOf(
      listNotes.matchRejected,
      getNote.matchRejected,
      createNote.matchRejected,
      archiveNote.matchRejected,
    ),
    effect: (action, listenerApi) => {
      const failure = (action as { payload?: unknown }).payload;
      if (
        !isRequestError(failure) ||
        !(
          failure.status === 404 ||
          (failure.status === 403 && listNotes.matchRejected(action))
        )
      ) {
        return;
      }
      const notebookId = selectSelectedNotebookId(
        listenerApi.getState() as AppRootState,
      );
      if (notebookId !== undefined) {
        void listenerApi.dispatch(verifyNotebookAccess(notebookId) as never);
      }
    },
  });

  listeners.startListening({
    actionCreator: notebookAccessLost,
    effect: ({ payload }, listenerApi) => {
      const state = listenerApi.getState() as AppRootState;
      const list = listNotes.select({ notebookId: payload.notebookId })(
        state,
      ).data;
      const open =
        state.router.current?.name === "notes.detail"
          ? state.router.current.params.noteId
          : undefined;
      const noteIds = new Set([...(list?.ids ?? []), ...(open ? [open] : [])]);
      const remove = (key: string): void => {
        listenerApi.dispatch(
          notesApi.internalActions.removeQueryResult({
            queryCacheKey: key as QueryCacheKey,
          }),
        );
      };
      remove(listNotesKey(payload.notebookId));
      for (const noteId of noteIds) {
        remove(noteKey(noteId));
      }
    },
  });

  return listeners.middleware;
}
