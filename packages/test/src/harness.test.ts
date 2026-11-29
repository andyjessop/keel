import { keelBaseQuery } from "@keel/core/http";
import { createRouter, route } from "@keel/router";
import { configureStore } from "@reduxjs/toolkit";
import { createApi } from "@reduxjs/toolkit/query";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  createTestHarness,
  DEFAULT_TIMEOUT_MS,
  type TestStoreOptions,
} from "./index.ts";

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
    enhancers: (getDefault) => getDefault().concat(options.recorder.enhancer),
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

  it("captures every action the store saw, with the final state", async () => {
    const app = harness();
    try {
      await app.navigate("home");
      expect(app.actions()).toContain("@@keel/router/COMMITTED");
      const lines = app
        .capture()
        .split("\n")
        .filter((line) => line.length > 0)
        .map((line) => JSON.parse(line));
      expect(lines.at(-1)?.s?.router?.current?.name).toBe("home");
    } finally {
      app.dispose();
    }
  });

  it("records a departure instead of loading a document", async () => {
    const app = harness();
    try {
      await app.navigate("home");
      app.dispatch(
        app.router.leave("https://billing.example/portal", {
          history: "replace",
        }),
      );
      expect(app.getState().router.departure).toEqual({
        url: "https://billing.example/portal",
        history: "replace",
      });
      expect(app.actions()).toContain("@@keel/router/LEAVE");
      expect(app.getState().router.current?.name).toBe("home");
    } finally {
      app.dispose();
    }
  });

  it("fails with the last assertion error when state never matches", async () => {
    const app = harness();
    try {
      await app.navigateToUrl("/nowhere");
      await expect(
        app.expectState(
          (state) => {
            expect(state.router.current?.name).toBe("home");
          },
          { timeoutMs: 50 },
        ),
      ).rejects.toThrow(
        /expected[\s\S]*The last \d+ actions[\s\S]*@@keel\/router/,
      );
    } finally {
      app.dispose();
    }
  });
});

describe("waiting", () => {
  const selectHello = api.endpoints.hello.select();

  it("waits ten seconds by default, so a slow reply doesn't fail a sound test", {
    timeout: 8000,
  }, async () => {
    const app = harness();
    try {
      app.http.get("/api/hello").reply(async () => {
        await new Promise((resolve) => setTimeout(resolve, 2200));
        return [200, { text: "slow" }];
      });
      app.dispatch(api.endpoints.hello.initiate());
      await app.expectState((state) => {
        expect(selectHello(state).data).toEqual({ text: "slow" });
      });
      expect(DEFAULT_TIMEOUT_MS).toBe(10_000);
    } finally {
      app.dispose();
    }
  });

  it("takes the app's own default limit from the harness config", async () => {
    const app = createTestHarness({
      createRouter: createTestRouter,
      createStore: createAppStore,
      timeoutMs: 50,
    });
    try {
      await expect(
        app.expectState((state) => {
          expect(state.router.current?.name).toBe("home");
        }),
      ).rejects.toThrow(/expected/);
    } finally {
      app.dispose();
    }
  });

  it("times out with the assertion's own message while the test fakes timers", {
    timeout: 3000,
  }, async () => {
    vi.useFakeTimers();
    const app = harness();
    try {
      await expect(
        app.expectState(
          (state) => {
            expect(state.router.current?.name).toBe("home");
          },
          { timeoutMs: 50 },
        ),
      ).rejects.toThrow(/expected[\s\S]*The last \d+ actions/);
    } finally {
      vi.useRealTimers();
      app.dispose();
    }
  });

  it("settles once every request the store started has its reply", async () => {
    const app = harness();
    try {
      app.http.get("/api/hello").delay(30).reply(200, { text: "hi" });
      app.dispatch(api.endpoints.hello.initiate());

      await app.settle();

      expect(selectHello(app.getState()).data).toEqual({ text: "hi" });
    } finally {
      app.dispose();
    }
  });

  it("settles in real time while the test fakes timers, and names what is still waiting", async () => {
    vi.useFakeTimers();
    const app = harness();
    try {
      let release!: () => void;
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      app.http.get("/api/hello").reply(async () => {
        await held;
        return [200, { text: "late" }];
      });
      app.dispatch(api.endpoints.hello.initiate());

      await expect(app.settle({ timeoutMs: 50 })).rejects.toThrow(
        /still waiting[\s\S]*GET \/api\/hello[\s\S]*hello\(undefined\)/,
      );

      release();
      await app.settle();
      expect(selectHello(app.getState()).data).toEqual({ text: "late" });
    } finally {
      vi.useRealTimers();
      app.dispose();
    }
  });
});

describe("isolation between tests", () => {
  const selectHello = api.endpoints.hello.select();

  it("doesn't blame a finished test's late request on the next test", async () => {
    const finished = harness();
    finished.dispose();
    const next = harness();
    try {
      // The finished test's store is still running, and asks for something late.
      await finished.dispatch(api.endpoints.hello.initiate());
      expect(selectHello(finished.getState()).isError).toBe(true);
      await next.navigate("home");
    } finally {
      expect(() => next.dispose()).not.toThrow();
    }
  });

  it("blames an unanswered request only on the harness whose store made it", async () => {
    const asking = harness();
    const other = harness();
    try {
      asking.dispatch(api.endpoints.hello.initiate());
      await expect(
        asking.expectState((state) => {
          expect(selectHello(state).data).toBeDefined();
        }),
      ).rejects.toThrow(/GET \/api\/hello/);
      await other.navigate("home");
      expect(() => other.dispose()).not.toThrow();
    } finally {
      expect(() => asking.dispose()).toThrow(/didn't set up/);
    }
  });

  it("fails when the test set up a response the app never asked for", () => {
    const app = harness();
    app.http.get("/api/hello").reply(200, { text: "hi" });
    expect(() => app.dispose()).toThrow(
      /never asked for[\s\S]*GET http:\/\/keel\.test:80\/api\/hello/,
    );
  });

  it("allows a response marked optional to go unused", () => {
    const app = harness();
    app.http.get("/api/hello").optionally().reply(200, { text: "hi" });
    expect(() => app.dispose()).not.toThrow();
  });
});
