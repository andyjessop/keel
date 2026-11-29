import type { ReduxRecorder } from "@keel/devtools";
import { createLiveClient, type LiveClient } from "@keel/live/client";
import { combineReducers, configureStore } from "@reduxjs/toolkit";

import { api } from "./api.ts";
import { notesUiReducer } from "./modules/notes/redux/catalogue.ts";
import { noteForm, noteFormTarget } from "./modules/notes/redux/editor.ts";
import {
  createSessionMiddleware,
  sessionReducer,
  signInForm,
  signInFormTarget,
} from "./modules/session/redux.ts";
import { recorder } from "./recorder.ts";
import { resolver } from "./requirements.ts";
import { type AppRouter, router } from "./router.ts";

export interface AppStoreOptions {
  router?: AppRouter;
  origin?: string;
  fetch?: typeof globalThis.fetch;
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
    notesUi: notesUiReducer,
    noteForm: noteForm.reducer,
  });
}

export type AppRootState = ReturnType<ReturnType<typeof createRootReducer>>;

export function createAppStore(options: AppStoreOptions = {}) {
  const instance = options.router ?? router;
  const extra = {
    // No fallback: tests pass the origin, and the browser has a window.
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
        noteFormTarget.middleware,
        createSessionMiddleware(),
      ),
    enhancers: (getDefault) =>
      getDefault().concat((options.recorder ?? recorder).enhancer),
  });
}

export type AppStore = ReturnType<typeof createAppStore>;
export type AppDispatch = AppStore["dispatch"];
