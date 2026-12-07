import type { RouteName } from "@keel/router";
import type { ComponentType } from "react";

import { NotFoundPage } from "./not-found.tsx";
import type { AppRoutes } from "./router.ts";

// One page per route. TypeScript fails until every route has one.
export const pages = {
  notFound: NotFoundPage,
} satisfies Record<RouteName<AppRoutes>, ComponentType>;
