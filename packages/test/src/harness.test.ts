import { keelBaseQuery } from "@keel/core/http";
import { createRouter, route } from "@keel/router";
import { configureStore } from "@reduxjs/toolkit";
import { createApi } from "@reduxjs/toolkit/query";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createTestHarness, type TestStoreOptions } from "./index.ts";

const routes = { home: route("/home"), notFound: route("/404") } as const;
const createTestRouter = () =>
  createRouter({ routes, fallback: "notFound", browser: null });
type AppRouter = ReturnType<typeof createTestRouter>;

const api = createApi({
  reducerPath: "api",
  baseQuery: keelBaseQuery(),
  endpoints: (build) => ({
    hello: build.query<{ text: string }, void>({
      query: () => ({
        path: "/api/hello",
        schema: z.object({ text: z.string() }),
      }),
    }),
  }),
});

function createAppStore(options: TestStoreOptions<AppRouter>) {
  return configureStore({
    reducer: { router: options.router.reducer, api: api.reducer },
    middleware: (getDefault) =>
      getDefault({
        thunk: {
          extraArgument: {
            origin: options.origin,
            fetch: options.fetch,
            live: options.live,
          },
        },
      }).concat(api.middleware, options.router.middleware),
  });
}

const harness = () =>
  createTestHarness({
    createRouter: createTestRouter,
    createStore: createAppStore,
  });

describe("createTestHarness", () => {
  it("navigates by name and by URL", async () => {
    const app = harness();
    try {
      expect(await app.navigate("home")).toBe("committed");
      expect(app.getState().router.current?.name).toBe("home");
      await app.navigateToUrl("/nowhere");
      expect(app.getState().router.current?.name).toBe("notFound");
    } finally {
      app.dispose();
    }
  });

  it("answers requests with Nock and waits for state", async () => {
    const app = harness();
    try {
      app.http.get("/api/hello").reply(200, { text: "hi" });
      app.dispatch(api.endpoints.hello.initiate());
      await app.expectState((state) => {
        expect(api.endpoints.hello.select()(state).data).toEqual({
          text: "hi",
        });
      });
    } finally {
      app.dispose();
    }
  });

  it("fails on a request the test didn't set up", async () => {
    const app = harness();
    app.dispatch(api.endpoints.hello.initiate());
    await expect(
      app.expectState((state) => {
        expect(api.endpoints.hello.select()(state).data).toBeDefined();
      }),
    ).rejects.toThrow(/GET \/api\/hello/);
    expect(() => app.dispose()).toThrow(/didn't set up/);
  });

  it("fails with the last assertion error when state never matches", async () => {
    const app = harness();
    try {
      await expect(
        app.expectState(
          (state) => {
            expect(state.router.current?.name).toBe("home");
          },
          { timeoutMs: 50 },
        ),
      ).rejects.toThrow(/expected/);
    } finally {
      app.dispose();
    }
  });
});
