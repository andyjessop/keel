import {
  createResolver,
  defineRequirements,
  type Resolver,
} from "@keel/core/resolve";

import { notebooksLoaded } from "./modules/notebooks/public.ts";
import { noteLoaded, notesLoaded } from "./modules/notes/public.ts";
import { signedIn } from "./modules/session/public.ts";
import { tokensLoaded } from "./modules/tokens/public.ts";
import type { AppRoutes } from "./router.ts";
import type { AppRootState } from "./store.ts";

export const requirements = defineRequirements<AppRoutes, AppRootState>({
  notes: [signedIn, notebooksLoaded, notesLoaded],
  // Runs after signedIn and notesLoaded, inherited from "notes". The note is
  // looked up on its own: the list is paged, so it can't say whether a note exists.
  "notes.detail": [noteLoaded],
  newNote: [signedIn, notebooksLoaded],
  accessTokens: [signedIn, tokensLoaded],
  device: [signedIn],
});

export const resolver: Resolver<AppRootState> = createResolver<AppRootState>({
  requirements,
});
export const selectRouteResolution = resolver.select;
