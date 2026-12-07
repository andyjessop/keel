import {
  createResolver,
  defineRequirements,
  type Resolver,
} from "@keel/core/resolve";

import type { AppRoutes } from "./router.ts";
import type { AppRootState } from "./store.ts";

// Route name → what the route needs before its page shows. Modules provide the requirements.
export const requirements = defineRequirements<AppRoutes, AppRootState>({});

export const resolver: Resolver<AppRootState> = createResolver<AppRootState>({
  requirements,
});
export const selectRouteResolution = resolver.select;
