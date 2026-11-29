import { createTestHarness } from "@keel/test";

import { createTestRouter } from "../router.ts";
import { createAppStore } from "../store.ts";

export const createAppTestHarness = () =>
  createTestHarness({
    createRouter: createTestRouter,
    createStore: createAppStore,
  });
