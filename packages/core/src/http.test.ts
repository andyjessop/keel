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
          empty: true,
        }),
      }),
      upload: build.mutation<{ id: string }, { id: string; file: Blob }>({
        query: ({ id, file }) => ({
          path: `/api/items/${id}/content`,
          method: "PUT",
          bytes: file,
          schema: z.object({ id: z.string() }),
        }),
      }),
      both: build.mutation<{ id: string }, void>({
        query: () => ({
          path: "/api/items/x/content",
          method: "PUT",
          body: { name: "a" },
          bytes: new Blob(["a"]),
          schema: z.object({ id: z.string() }),
        }),
      }),
      replay: build.mutation<
        { id: string },
        { name: string; commandId: string }
      >({
        query: ({ name, commandId }) => ({
          path: "/api/items",
          method: "POST",
          body: { name },
          commandId,
          schema: z.object({ id: z.string() }),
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

const problem = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/problem+json", ...headers },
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
      problem(409, {
        type: "about:blank",
        title: "Conflict",
        status: 409,
        code: "taken",
        detail: "That name is taken.",
        requestId: "req-1",
      }),
    );
    await expect(
      store.dispatch(api.endpoints.save.initiate({ name: "a" })).unwrap(),
    ).rejects.toEqual({
      status: 409,
      code: "taken",
      detail: "That name is taken.",
      requestId: "req-1",
    });
  });

  it("accepts the problem media type with parameters and in any case", async () => {
    const { api, store } = setup(() =>
      json(
        400,
        { code: "invalid_request", detail: "Bad.", requestId: "r" },
        { "content-type": "Application/Problem+JSON; charset=utf-8" },
      ),
    );
    const result = await store.dispatch(api.endpoints.list.initiate({}));
    expect(result.error).toMatchObject({ code: "invalid_request" });
  });

  it("does not read an error body that isn't a problem document", async () => {
    // A JSON body under the wrong media type, and an HTML page from a proxy:
    // neither may supply a code or a sentence for people.
    const wrongType = setup(() =>
      json(
        409,
        { code: "taken", detail: "Anything", requestId: "body" },
        { "x-request-id": "hdr" },
      ),
    );
    const first = await wrongType.store.dispatch(
      wrongType.api.endpoints.list.initiate({}),
    );
    expect(first.error).toEqual({
      status: 409,
      code: "HTTP_409",
      detail: "",
      requestId: "hdr",
    });

    const html = setup(
      () =>
        new Response("<h1>Bad gateway</h1>", {
          status: 502,
          headers: { "content-type": "text/html" },
        }),
    );
    const second = await html.store.dispatch(
      html.api.endpoints.list.initiate({}),
    );
    expect(second.error).toEqual({
      status: 502,
      code: "HTTP_502",
      detail: "",
      requestId: null,
    });
  });

  it("keeps the status and drops the text when a problem document is malformed", async () => {
    const { api, store } = setup(() =>
      problem(500, { code: 7, detail: ["no"] }, { "x-request-id": "hdr" }),
    );
    const result = await store.dispatch(api.endpoints.list.initiate({}));
    expect(result.error).toEqual({
      status: 500,
      code: "INVALID_PROBLEM",
      detail: "",
      requestId: "hdr",
    });
  });

  it("falls back to the status and the request id header when the problem has no code", async () => {
    const { api, store } = setup(() =>
      problem(503, { title: "Unavailable" }, { "x-request-id": "hdr" }),
    );
    const result = await store.dispatch(api.endpoints.list.initiate({}));
    expect(result.error).toMatchObject({
      status: 503,
      code: "HTTP_503",
      requestId: "hdr",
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

  it("sends mutations as JSON with an idempotency key and accepts an explicitly empty response", async () => {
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

  it("fails an explicitly empty endpoint that receives a body", async () => {
    const { api, store } = setup(() => json(200, { surprise: true }));
    const result = await store.dispatch(api.endpoints.remove.initiate("a"));
    expect(result.error).toMatchObject({
      status: 200,
      code: "UNEXPECTED_BODY",
    });
  });

  it("fails a missing body when the endpoint declared one, differently from a declared empty success", async () => {
    const { api, store } = setup(() => new Response(null, { status: 204 }));
    const missing = await store.dispatch(
      api.endpoints.save.initiate({ name: "a" }),
    );
    expect(missing.error).toMatchObject({
      status: 204,
      code: "EMPTY_RESPONSE",
    });
    const empty = await store.dispatch(api.endpoints.remove.initiate("a"));
    expect(empty).toEqual({ data: undefined });
  });

  it("sends nothing for a request that declares neither a schema nor an empty success", async () => {
    const calls: unknown[] = [];
    const api = createApi({
      reducerPath: "api",
      baseQuery: keelBaseQuery(),
      endpoints: (build) => ({
        undeclared: build.query<unknown, void>({
          // A JavaScript caller can leave both out; the types forbid it.
          query: () => ({ path: "/api/x" }) as never,
        }),
      }),
    });
    const store = configureStore({
      reducer: { api: api.reducer },
      middleware: (getDefault) =>
        getDefault({
          thunk: {
            extraArgument: {
              origin: "http://keel.test",
              fetch: (() => {
                calls.push(1);
                return Promise.resolve(json(200, {}));
              }) as unknown as typeof globalThis.fetch,
            },
          },
        }).concat(api.middleware),
    });
    const result = await store.dispatch(api.endpoints.undeclared.initiate());
    expect(result.error).toMatchObject({ code: "NO_SCHEMA" });
    expect(calls).toHaveLength(0);
  });

  it("makes a new key for each new mutation and reuses an explicit command id to replay one", async () => {
    const { api, store, calls } = setup(() => json(201, { id: "a" }));
    await store.dispatch(api.endpoints.save.initiate({ name: "a" }));
    await store.dispatch(api.endpoints.save.initiate({ name: "a" }));
    await store.dispatch(
      api.endpoints.replay.initiate({ name: "a", commandId: "intent-1" }),
    );
    await store.dispatch(
      api.endpoints.replay.initiate({ name: "a", commandId: "intent-1" }),
    );
    const keys = calls.map((call) =>
      new Headers(call.init.headers).get("idempotency-key"),
    );
    expect(keys[0]).not.toBe(keys[1]);
    expect(keys[2]).toBe("intent-1");
    expect(keys[3]).toBe("intent-1");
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

  it("sends a blob as the request's bytes, with the octet-stream type, the CSRF token and a key", async () => {
    const { api, store, calls } = setup(() => json(200, { id: "a" }), {
      csrf: (state) => state.token,
    });
    const file = new Blob([new Uint8Array([1, 2, 3, 4])]);
    const result = await store.dispatch(
      api.endpoints.upload.initiate({ id: "a", file }),
    );
    expect(result.data).toEqual({ id: "a" });
    const call = calls[0];
    expect(call?.init.method).toBe("PUT");
    expect(call?.init.body).toBe(file);
    const headers = new Headers(call?.init.headers);
    expect(headers.get("content-type")).toBe("application/octet-stream");
    expect(headers.get("x-csrf-token")).toBe("tok");
    expect(headers.get("idempotency-key")).toMatch(/.+/);
  });

  it("refuses to send a request that has both a JSON body and bytes", async () => {
    const { api, store, calls } = setup(() => json(200, { id: "a" }));
    const result = await store.dispatch(api.endpoints.both.initiate());
    expect(result.error).toMatchObject({ status: 0, code: "AMBIGUOUS_BODY" });
    expect(calls).toHaveLength(0);
  });
});
