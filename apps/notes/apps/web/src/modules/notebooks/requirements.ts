import { prefetch } from "@keel/core/resolve";

import { notebooksApi } from "./redux/catalogue.ts";

/**
 * Start loading the notebooks I belong to for as long as the notes area is
 * open, without making any route wait for it. The switcher draws its own
 * loading state, and a note's page never depends on it.
 */
export const notebooksLoaded = prefetch(notebooksApi.endpoints.listNotebooks);
