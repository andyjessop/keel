import { configureStore, Tuple } from "@reduxjs/toolkit";

import { createTestRouter } from "../router.ts";
import { type AppRootState, createRootReducer } from "../store.ts";

/**
 * A store for component unit tests: the app's real reducers and a hand-made
 * starting state, with no middleware, so nothing loads or reacts.
 */
export function createUnitStore(preloadedState: Partial<AppRootState> = {}) {
  return configureStore({
    reducer: createRootReducer(createTestRouter()),
    preloadedState,
    middleware: () => new Tuple(),
  });
}
