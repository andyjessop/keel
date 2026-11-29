import { configureStore } from "@reduxjs/toolkit";
import { createApi } from "@reduxjs/toolkit/query";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { keelBaseQuery } from "./http.ts";

type Handler = (url: URL, init: RequestInit) => Response | Promise<Response>;

function setup(
  handler: Handler,
  options: Parameters<typeof keelBaseQuery<{ token: string | null }>>[0] = {},
) {
  const calls: Array<{ url: URL; init: RequestInit }> = [];
  const fetch = (async (input: URL, init: RequestInit) => {
    calls.push({ url: input, init });
    return handler(input, init);
  }) as unknown as typeof globalThis.fetch;
  const api = createApi({
    reducerPath: "api",
    baseQuery: keelBaseQuery<{ token: string | null }>(options),
    endpoints: (build) => ({
      list: build.query<{ items: string[] }, { q?: string }>({
        query: ({ q }) => ({
          path: "/api/items",
          params: { q },
          schema: z.object({ items: z.array(z.string()) }),
        }),
      }),
      save: build.mutation<{ id: string }, { name: string }>({
        query: (body) => ({
          path: "/api/items",
          method: "POST",
          body,
          schema: z.object({ id: z.string() }),
        }),
      }),
      signIn: build.mutation<{ id: string }, void>({
        query: () => ({
          path: "/api/session",
          method: "POST",
          csrf: false,
          schema: z.object({ id: z.string() }),
        }),
      }),
      remove: build.mutation<undefined, string>({
        query: (id) => ({
          path: `/api/items/${encodeURIComponent(id)}`,
          method: "DELETE",
        }),
      }),
    }),
  });
  const store = configureStore({
    reducer: {
      api: api.reducer,
      token: (state: string | null = "tok") => state,
    },
    middleware: (getDefault) =>
      getDefault({
        thunk: { extraArgument: { origin: "http://keel.test", fetch } },
      }).concat(api.middleware),
  });
  return { api, store, calls };
}

const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

describe("keelBaseQuery", () => {
  it("sends a same-origin GET with query params and parses the body with the schema", async () => {
    const { api, store, calls } = setup(() => json(200, { items: ["a"] }));
    const result = await store.dispatch(
      api.endpoints.list.initiate({ q: "x" }),
    );
    expect(result.data).toEqual({ items: ["a"] });
    expect(calls[0]?.url.href).toBe("http://keel.test/api/items?q=x");
    expect(
      new Headers(calls[0]?.init.headers).get("idempotency-key"),
    ).toBeNull();
  });

  it("fails a response that doesn't match its schema instead of casting it", async () => {
    const { api, store } = setup(() => json(200, { items: [1] }));
    const result = await store.dispatch(api.endpoints.list.initiate({}));
    expect(result.error).toMatchObject({
      status: 200,
      code: "INVALID_RESPONSE",
      detail: "",
    });
  });

  it("turns a problem document into a request error", async () => {
    const { api, store } = setup(() =>
      json(409, {
        code: "TAKEN",
        detail: "That name is taken.",
        requestId: "req-1",
      }),
    );
    await expect(
      store.dispatch(api.endpoints.save.initiate({ name: "a" })).unwrap(),
    ).rejects.toEqual({
      status: 409,
      code: "TAKEN",
      detail: "That name is taken.",
      requestId: "req-1",
    });
  });

  it("uses the x-request-id header when the body has none", async () => {
    const { api, store } = setup(
      () =>
        new Response("oops", {
          status: 500,
          headers: { "x-request-id": "hdr" },
        }),
    );
    const result = await store.dispatch(api.endpoints.list.initiate({}));
    expect(result.error).toMatchObject({
      status: 500,
      code: "HTTP_500",
      requestId: "hdr",
    });
  });

  it("sends mutations as JSON with an idempotency key and accepts an empty response", async () => {
    const { api, store, calls } = setup(
      () => new Response(null, { status: 204 }),
    );
    const result = await store.dispatch(api.endpoints.remove.initiate("a b"));
    expect(result).toEqual({ data: undefined });
    expect(calls[0]?.url.pathname).toBe("/api/items/a%20b");
    expect(new Headers(calls[0]?.init.headers).get("idempotency-key")).toMatch(
      /.+/,
    );
  });

  it("refuses a response body when the endpoint has no schema", async () => {
    const { api, store } = setup(() => json(200, { surprise: true }));
    const result = await store.dispatch(api.endpoints.remove.initiate("a"));
    expect(result.error).toMatchObject({ code: "NO_SCHEMA" });
  });

  it("reports a network failure with status 0, and retries with the same idempotency key", async () => {
    let attempts = 0;
    const { api, store, calls } = setup(
      () => {
        attempts += 1;
        if (attempts < 3) {
          throw new TypeError("fetch failed");
        }
        return json(201, { id: "a" });
      },
      { retries: 2, retryDelayMs: () => 0 },
    );
    const result = await store.dispatch(
      api.endpoints.save.initiate({ name: "a" }),
    );
    expect(result.data).toEqual({ id: "a" });
    const keys = calls.map((call) =>
      new Headers(call.init.headers).get("idempotency-key"),
    );
    expect(new Set(keys).size).toBe(1);

    const failing = setup(() => {
      throw new TypeError("fetch failed");
    });
    const failed = await failing.store.dispatch(
      failing.api.endpoints.list.initiate({}),
    );
    expect(failed.error).toMatchObject({ status: 0, code: "NETWORK" });
  });

  it("sends the CSRF token on mutations, and refuses to send without one", async () => {
    const withToken = setup(() => json(201, { id: "a" }), {
      csrf: (state) => state.token,
    });
    await withToken.store.dispatch(
      withToken.api.endpoints.save.initiate({ name: "a" }),
    );
    expect(
      new Headers(withToken.calls[0]?.init.headers).get("x-csrf-token"),
    ).toBe("tok");

    const noToken = setup(() => json(201, { id: "a" }), { csrf: () => null });
    const result = await noToken.store.dispatch(
      noToken.api.endpoints.save.initiate({ name: "a" }),
    );
    expect(result.error).toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });
    expect(noToken.calls).toHaveLength(0);
  });
});
