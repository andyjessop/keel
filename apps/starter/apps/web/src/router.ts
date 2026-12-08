import {
  createRouter,
  type RouteName,
  type RouterState,
  route,
  type TypedRouter,
} from "@keel/router";

import { copy } from "./copy.ts";

export const routes = {
  notFound: route("/404", { title: copy.app.title.notFound }),
} as const;

export type AppRoutes = typeof routes;
export type AppRouteName = RouteName<AppRoutes>;
export type AppRouterState = RouterState<AppRoutes>;
export type AppRouter = TypedRouter<AppRoutes>;

export const router: AppRouter = createRouter({ routes, fallback: "notFound" });
export const createTestRouter = (): AppRouter =>
  createRouter({ routes, fallback: "notFound", browser: null });

export const selectRouteName = (state: {
  router: AppRouterState;
}): AppRouteName | null => state.router.current?.name ?? null;
