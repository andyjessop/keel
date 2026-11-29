import { createRouter, type RouterState, route } from "@keel/router";
import { configureStore } from "@reduxjs/toolkit";
import { createApi } from "@reduxjs/toolkit/query";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { keelBaseQuery } from "./http.ts";
import {
  createResolver,
  defineRequirements,
  exists,
  failed,
  pending,
  prefetch,
  query,
  ready,
  redirect,
  requirement,
} from "./resolve.ts";

const routes = {
  signIn: route("/sign-in"),
  notes: route("/notes", {
    children: (child) => ({ detail: child("/:noteId") }),
  }),
  other: route("/other"),
  notFound: route("/404"),
} as const;

type Responses = Record<string, () => Response | Promise<Response>>;

function setup(responses: Responses) {
  const requests: string[] = [];
  const fetch = (async (url: URL) => {
    requests.push(url.pathname);
    const respond = responses[url.pathname];
    if (!respond) {
      return new Response(JSON.stringify({ code: "MISSING" }), { status: 500 });
    }
    return respond();
  }) as unknown as typeof globalThis.fetch;

  const router = createRouter({ routes, fallback: "notFound", browser: null });
  const api = createApi({
    reducerPath: "api",
    baseQuery: keelBaseQuery(),
    keepUnusedDataFor: 0,
    endpoints: (build) => ({
      session: build.query<{ user: string }, void>({
        query: () => ({
          path: "/api/session",
          schema: z.object({ user: z.string() }),
        }),
      }),
      notes: build.query<{ ids: string[] }, void>({
        query: () => ({
          path: "/api/notes",
          schema: z.object({ ids: z.array(z.string()) }),
        }),
      }),
      note: build.query<{ id: string }, { id: string }>({
        query: ({ id }) => ({
          path: `/api/notes/${id}`,
          schema: z.object({ id: z.string() }),
        }),
      }),
    }),
  });

  type State = {
    router: RouterState<typeof routes>;
    api: ReturnType<typeof api.reducer>;
  };
  const signedIn = requirement<State>({
    start: () => api.endpoints.session.initiate(),
    check: (state, current) => {
      const result = api.endpoints.session.select()(state);
      if (result.data) {
        return ready();
      }
      if (result.isError) {
        return redirect(router.replace("signIn"));
      }
      void current;
      return pending();
    },
  });
  const notesLoaded = query(api.endpoints.notes, {
    message: "The notes could not be loaded.",
  });
  const noteExists = exists(api.endpoints.notes, {
    id: (current) => current.params.noteId ?? "",
    has: (data, id) => data.ids.includes(id),
    message: "This note could not be found.",
  });
  const notePrefetched = prefetch(api.endpoints.note, {
    arg: (current) => ({ id: current.params.noteId ?? "" }),
  });
  const requirements = defineRequirements<typeof routes, State>({
    notes: [signedIn, notesLoaded],
    "notes.detail": [noteExists, notePrefetched],
    other: [
      requirement<State>({
        check: () => failed("unavailable", "Down for maintenance."),
      }),
    ],
  });
  const resolver = createResolver<State>({ requirements });

  const store = configureStore({
    reducer: { router: router.reducer, api: api.reducer },
    middleware: (getDefault) =>
      getDefault({
        thunk: { extraArgument: { origin: "http://keel.test", fetch } },
      }).concat(api.middleware, router.middleware, resolver.middleware),
  });

  const until = async (predicate: () => boolean): Promise<void> => {
    for (let i = 0; i < 50 && !predicate(); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };
  return { api, router, store, resolver, requests, until };
}

const ok = (body: unknown) => () =>
  new Response(JSON.stringify(body), { status: 200 });

describe("route resolution", () => {
  it("is pending before the first commit and while requirements load", async () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const app = setup({
      "/api/session": async () => {
        await held;
        return ok({ user: "ada" })();
      },
      "/api/notes": ok({ ids: ["a"] }),
    });
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "pending",
    });
    await app.store.dispatch(app.router.navigate("notes"));
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "pending",
    });
    release();
    await app.until(
      () => app.resolver.select(app.store.getState()).status === "ready",
    );
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "ready",
    });
  });

  it("inherits parent requirements, shares the list subscription, and reports a missing item as not found", async () => {
    const app = setup({
      "/api/session": ok({ user: "ada" }),
      "/api/notes": ok({ ids: ["a"] }),
      "/api/notes/a": ok({ id: "a" }),
      "/api/notes/missing": ok({ id: "missing" }),
    });
    await app.store.dispatch(
      app.router.navigate("notes.detail", { params: { noteId: "a" } }),
    );
    await app.until(
      () => app.resolver.select(app.store.getState()).status === "ready",
    );
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "ready",
    });
    expect(app.requests.filter((path) => path === "/api/notes")).toHaveLength(
      1,
    );
    expect(app.requests).toContain("/api/notes/a");
    expect(app.requests).toContain("/api/session"); // inherited from "notes"

    await app.store.dispatch(
      app.router.navigate("notes.detail", { params: { noteId: "missing" } }),
    );
    await app.until(
      () => app.resolver.select(app.store.getState()).status === "failed",
    );
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "failed",
      reason: "not-found",
      message: "This note could not be found.",
    });
    expect(app.requests.filter((path) => path === "/api/notes")).toHaveLength(
      1,
    );
  });

  it("maps a failed load to its reason and message", async () => {
    const app = setup({
      "/api/session": ok({ user: "ada" }),
      "/api/notes": () =>
        new Response(JSON.stringify({ code: "DOWN" }), { status: 503 }),
    });
    await app.store.dispatch(app.router.navigate("notes"));
    await app.until(
      () => app.resolver.select(app.store.getState()).status === "failed",
    );
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "failed",
      reason: "unavailable",
      message: "The notes could not be loaded.",
    });
  });

  it("dispatches a redirect once", async () => {
    const app = setup({
      "/api/session": () => new Response("{}", { status: 401 }),
    });
    await app.store.dispatch(app.router.navigate("notes"));
    await app.until(
      () => app.store.getState().router.current?.name === "signIn",
    );
    expect(app.store.getState().router.current?.name).toBe("signIn");
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "ready",
    });
  });

  it("applies a parent's redirect to its child routes", async () => {
    const app = setup({
      "/api/session": () => new Response("{}", { status: 401 }),
      "/api/notes": ok({ ids: ["a"] }),
    });
    await app.store.dispatch(
      app.router.navigate("notes.detail", { params: { noteId: "a" } }),
    );
    await app.until(
      () => app.store.getState().router.current?.name === "signIn",
    );
    expect(app.store.getState().router.current?.name).toBe("signIn");
  });

  it("releases subscriptions the next route doesn't need", async () => {
    const app = setup({
      "/api/session": ok({ user: "ada" }),
      "/api/notes": ok({ ids: ["a"] }),
      "/api/notes/a": ok({ id: "a" }),
    });
    await app.store.dispatch(
      app.router.navigate("notes.detail", { params: { noteId: "a" } }),
    );
    await app.until(
      () => app.resolver.select(app.store.getState()).status === "ready",
    );
    await app.store.dispatch(app.router.navigate("other"));
    await app.until(
      () => app.store.getState().api.queries['note({"id":"a"})'] === undefined,
    );
    expect(
      app.store.getState().api.queries['note({"id":"a"})'],
    ).toBeUndefined();
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "failed",
      reason: "unavailable",
      message: "Down for maintenance.",
    });
  });

  it("starts the route's requirements again after an API reset, and they finish", async () => {
    const app = setup({
      "/api/session": ok({ user: "ada" }),
      "/api/notes": ok({ ids: ["a"] }),
    });
    await app.store.dispatch(app.router.navigate("notes"));
    await app.until(
      () => app.resolver.select(app.store.getState()).status === "ready",
    );
    app.store.dispatch(app.api.util.resetApiState());
    await app.until(
      () =>
        app.store.getState().api.queries["session(undefined)"]?.status ===
          "fulfilled" &&
        app.store.getState().api.queries["notes(undefined)"]?.status ===
          "fulfilled",
    );
    expect(app.requests.filter((path) => path === "/api/notes")).toHaveLength(
      2,
    );
    // RTK Query aborts every running query after a reset has passed through
    // its middleware, so requirements restarted any earlier would be aborted,
    // the session check would fail and the route would redirect to sign in.
    expect(app.store.getState().api.queries["session(undefined)"]).toEqual(
      expect.objectContaining({ status: "fulfilled", data: { user: "ada" } }),
    );
    expect(app.store.getState().router.current?.name).toBe("notes");
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "ready",
    });
  });

  it("loads the route a navigation commits straight after an API reset, as signing in does", async () => {
    const app = setup({
      "/api/session": ok({ user: "ada" }),
      "/api/notes": ok({ ids: ["a"] }),
    });
    await app.store.dispatch(app.router.navigate("signIn"));
    app.store.dispatch(app.api.util.resetApiState());
    const navigation = app.store.dispatch(app.router.replace("notes"));
    await navigation;
    await app.until(
      () => app.resolver.select(app.store.getState()).status !== "pending",
    );

    expect(app.store.getState().router.current?.name).toBe("notes");
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "ready",
    });
    expect(app.requests.filter((path) => path === "/api/session")).toHaveLength(
      1,
    );
  });

  it("loads a failed route again after an API reset, as a Try again button does", async () => {
    let notesUp = false;
    const app = setup({
      "/api/session": ok({ user: "ada" }),
      "/api/notes": () =>
        notesUp
          ? ok({ ids: ["a"] })()
          : new Response(JSON.stringify({ code: "DOWN" }), { status: 503 }),
    });
    await app.store.dispatch(app.router.navigate("notes"));
    await app.until(
      () => app.resolver.select(app.store.getState()).status === "failed",
    );
    expect(app.resolver.select(app.store.getState())).toMatchObject({
      status: "failed",
      reason: "unavailable",
    });

    notesUp = true;
    app.store.dispatch(app.api.util.resetApiState());
    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "pending",
    });
    await app.until(
      () => app.resolver.select(app.store.getState()).status !== "pending",
    );

    expect(app.resolver.select(app.store.getState())).toEqual({
      status: "ready",
    });
    expect(app.store.getState().router.current?.name).toBe("notes");
  });

  it("returns the same object while the resolution doesn't change", async () => {
    const app = setup({});
    await app.store.dispatch(app.router.navigate("other"));
    const first = app.resolver.select(app.store.getState());
    app.store.dispatch({ type: "unrelated" });
    expect(app.resolver.select(app.store.getState())).toBe(first);
  });
});
