import type { ReduxRecorder } from "@keel/devtools";
import { createLiveClient, type LiveClient } from "@keel/live/client";
import { combineReducers, configureStore } from "@reduxjs/toolkit";

import { api } from "./api.ts";
import {
  attachmentUploadsReducer,
  createAttachmentsMiddleware,
} from "./modules/attachments/public.ts";
import {
  createDeviceMiddleware,
  deviceForm,
  deviceFormTarget,
  deviceReducer,
} from "./modules/device/redux.ts";
import { notebookAccessReducer } from "./modules/notebooks/redux/access.ts";
import {
  createSharingMiddleware,
  shareForm,
  shareFormTarget,
  sharingReducer,
} from "./modules/notebooks/redux/sharing.ts";
import { createNotebookAccessMiddleware } from "./modules/notes/redux/access.ts";
import { createActivityMiddleware } from "./modules/notes/redux/activity.ts";
import { notesUiReducer } from "./modules/notes/redux/catalogue.ts";
import {
  createNotesMiddleware,
  noteForm,
  noteFormTarget,
  noteSaveReducer,
} from "./modules/notes/redux/editor.ts";
import {
  createSessionMiddleware,
  sessionReducer,
  signInForm,
  signInFormTarget,
  signUpForm,
  signUpFormTarget,
} from "./modules/session/redux.ts";
import {
  createTokensMiddleware,
  revealReducer,
  tokenForm,
  tokenFormTarget,
} from "./modules/tokens/redux/creation.ts";
import { revocationReducer } from "./modules/tokens/redux/revocation.ts";
import { recorder } from "./recorder.ts";
import { resolver } from "./requirements.ts";
import { type AppRouter, router } from "./router.ts";

export interface AppStoreOptions {
  router?: AppRouter;
  origin?: string;
  fetch?: typeof globalThis.fetch;
  /** The live socket client. Tests pass a fake; the app opens real WebSockets. */
  live?: LiveClient;
  /** The test harness passes a recorder per test; the app uses its own otherwise. */
  recorder?: ReduxRecorder;
}

/** The app's reducers. The state type comes from here, not from the store, so nothing is circular. */
export function createRootReducer(instance: AppRouter) {
  return combineReducers({
    router: instance.reducer,
    [api.reducerPath]: api.reducer,
    session: sessionReducer,
    signInForm: signInForm.reducer,
    signUpForm: signUpForm.reducer,
    notesUi: notesUiReducer,
    noteForm: noteForm.reducer,
    noteSave: noteSaveReducer,
    shareForm: shareForm.reducer,
    sharing: sharingReducer,
    attachmentUploads: attachmentUploadsReducer,
    notebookAccess: notebookAccessReducer,
    tokenForm: tokenForm.reducer,
    tokenReveal: revealReducer,
    revocation: revocationReducer,
    deviceForm: deviceForm.reducer,
    device: deviceReducer,
  });
}

export type AppRootState = ReturnType<ReturnType<typeof createRootReducer>>;

export function createAppStore(options: AppStoreOptions = {}) {
  const instance = options.router ?? router;
  const extra = {
    // No fallback: tests and scripts pass the origin, and the browser has a window.
    origin: options.origin ?? window.location.origin,
    fetch: options.fetch ?? globalThis.fetch.bind(globalThis),
    live: options.live ?? createLiveClient(globalThis.WebSocket),
  };
  return configureStore({
    reducer: createRootReducer(instance),
    middleware: (getDefault) =>
      getDefault({ thunk: { extraArgument: extra } }).concat(
        api.middleware,
        instance.middleware,
        resolver.middleware,
        signInFormTarget.middleware,
        signUpFormTarget.middleware,
        noteFormTarget.middleware,
        shareFormTarget.middleware,
        tokenFormTarget.middleware,
        deviceFormTarget.middleware,
        createAttachmentsMiddleware(),
        createNotesMiddleware(),
        createNotebookAccessMiddleware(),
        createActivityMiddleware(),
        createSharingMiddleware(),
        createTokensMiddleware(),
        createDeviceMiddleware(),
        createSessionMiddleware(),
      ),
    enhancers: (getDefault) =>
      getDefault().concat((options.recorder ?? recorder).enhancer),
  });
}

export type AppStore = ReturnType<typeof createAppStore>;
export type AppDispatch = AppStore["dispatch"];
