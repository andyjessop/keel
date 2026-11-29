import {
  createResolver,
  defineRequirements,
  type Resolver,
} from "@keel/core/resolve";

import { noteExists, notesLoaded } from "./modules/notes/public.ts";
import { signedIn } from "./modules/session/public.ts";
import type { AppRoutes } from "./router.ts";
import type { AppRootState } from "./store.ts";

export const requirements = defineRequirements<AppRoutes, AppRootState>({
  notes: [signedIn, notesLoaded],
  "notes.detail": [noteExists], // runs after signedIn and notesLoaded, inherited from "notes"
  newNote: [signedIn],
});

export const resolver: Resolver<AppRootState> = createResolver<AppRootState>({
  requirements,
});
export const selectRouteResolution = resolver.select;
