import {
  createRouter,
  q,
  type RouteName,
  type RouterState,
  route,
  type TypedRouter,
} from "@keel/router";

import { copy } from "./copy.ts";

export const routes = {
  signIn: route("/sign-in", {
    title: copy.app.title.signIn,
    query: { returnTo: q.optional(q.string) },
  }),
  signUp: route("/sign-up", { title: copy.app.title.signUp }),
  notes: route("/notes", {
    title: copy.app.title.notes,
    query: {
      sort: q.default(q.enum("updated", "title"), "updated"),
      // Which notebook's notes to show. Left out, it is the person's own.
      notebook: q.optional(q.string),
    },
    children: (child) => ({
      detail: child("/:noteId", { title: copy.app.title.noteDetail }),
    }),
  }),
  newNote: route("/new-note", {
    title: copy.app.title.newNote,
    query: { notebook: q.optional(q.string) },
  }),
  accessTokens: route("/access-tokens", { title: copy.app.title.accessTokens }),
  // Where a command line sends a person to approve its sign-in. The code is in
  // the link it prints, so the name of the parameter is Better Auth's.
  device: route("/device", {
    title: copy.app.title.device,
    query: { user_code: q.optional(q.string) },
  }),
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
