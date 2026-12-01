import { keelBaseQuery } from "@keel/core/http";
import { configureStore } from "@reduxjs/toolkit";
import { createApi } from "@reduxjs/toolkit/query";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createFakeLiveClient, liveQuery } from "./client.ts";

const listSchema = z.object({ items: z.array(z.object({ id: z.string() })) });

function setup() {
  const live = createFakeLiveClient();
  const api = createApi({
    reducerPath: "api",
    baseQuery: keelBaseQuery(),
    keepUnusedDataFor: 0,
    endpoints: () => ({}),
  });
  const liveApi = api.injectEndpoints({
    endpoints: (build) => ({
      liveNotes: build.query<{ ids: string[] }, void>(
        liveQuery(api, "/v1/live/notes", listSchema, {
          transform: (body) => ({ ids: body.items.map((item) => item.id) }),
          attempts: 1,
        }),
      ),
    }),
  });
  const store = configureStore({
    reducer: { api: api.reducer },
    middleware: (getDefault) =>
      getDefault({
        thunk: { extraArgument: { origin: "http://keel.test", fetch, live } },
      }).concat(api.middleware),
  });
  const select = () => liveApi.endpoints.liveNotes.select()(store.getState());
  const until = async (predicate: () => boolean): Promise<void> => {
    for (let i = 0; i < 100 && !predicate(); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };
  const settle = (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, 20));
  return { live, liveApi, store, select, until, settle };
}

const path = "/v1/live/notes";

describe("liveQuery", () => {
  it("resolves with the first snapshot and follows later ones", async () => {
    const app = setup();
    app.live.push(path, { items: [{ id: "a" }] });
    const sub = app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().data !== undefined);
    expect(app.select().data).toEqual({ ids: ["a"] });

    app.live.push(path, { items: [{ id: "a" }, { id: "b" }] });
    await app.until(() => app.select().data?.ids.length === 2);
    expect(app.select().data).toEqual({ ids: ["a", "b"] });

    sub.unsubscribe();
    await app.until(() => !app.live.isOpen(path));
    expect(app.live.isOpen(path)).toBe(false);
  });

  it("fails a snapshot that doesn't match the schema", async () => {
    const app = setup();
    app.live.push(path, { items: "nope" });
    app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().isError);
    expect(app.select().error).toMatchObject({ code: "INVALID_RESPONSE" });
    expect(app.live.isOpen(path)).toBe(false);
  });

  it("starts following after a first load that failed and was then retried", async () => {
    const app = setup();
    app.live.push(path, { items: "nope" });
    const sub = app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().isError);
    expect(app.select().data).toBeUndefined();

    // The server is right again and the caller asks again, as "Try again" does.
    app.live.push(path, { items: [{ id: "a" }] });
    app.store.dispatch(
      app.liveApi.endpoints.liveNotes.initiate(undefined, {
        forceRefetch: true,
        subscribe: false,
      }),
    );
    await app.until(() => app.select().data !== undefined);
    expect(app.select().data).toEqual({ ids: ["a"] });

    // The retry only fetched the first snapshot if nothing keeps the socket open.
    app.live.push(path, { items: [{ id: "a" }, { id: "b" }] });
    await app.until(() => app.select().data?.ids.length === 2);
    expect(app.select().data).toEqual({ ids: ["a", "b"] });
    expect(app.live.isOpen(path)).toBe(true);

    sub.unsubscribe();
    await app.until(() => !app.live.isOpen(path));
    expect(app.live.isOpen(path)).toBe(false);
  });

  it("reports a terminal close as a 404 error, even after data loaded", async () => {
    const app = setup();
    app.live.push(path, { items: [{ id: "a" }] });
    app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().data !== undefined);

    app.live.close(path, 4004);
    await app.until(() => app.select().isError);
    expect(app.select().error).toMatchObject({ status: 404 });
  });

  it("reconnects after a drop and keeps following", async () => {
    const app = setup();
    app.live.push(path, { items: [{ id: "a" }] });
    app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().data !== undefined);

    app.live.close(path, 1006);
    await app.until(() => app.live.isOpen(path));
    expect(app.live.isOpen(path)).toBe(true);
    app.live.push(path, { items: [] });
    await app.until(() => app.select().data?.ids.length === 0);
    expect(app.select().data).toEqual({ ids: [] });
  });
});

describe("liveQuery and the wire rules", () => {
  async function loaded() {
    const app = setup();
    app.live.push(path, { items: [{ id: "a" }] }, 5);
    app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().data !== undefined);
    return app;
  }

  it("ignores a snapshot older than the last one it saw", async () => {
    const app = await loaded();
    app.live.push(path, { items: [] }, 4);
    await app.settle();
    expect(app.select().data).toEqual({ ids: ["a"] });

    app.live.push(path, { items: [{ id: "a" }, { id: "b" }] }, 6);
    await app.until(() => app.select().data?.ids.length === 2);
    expect(app.select().data).toEqual({ ids: ["a", "b"] });
  });

  it("drops frames that aren't a snapshot from a server, without changing state", async () => {
    const app = await loaded();
    const frames = [
      "not json",
      "[]",
      '{"type":"more","cursor":"*"}',
      '{"type":"snapshot","revision":-1,"data":{"items":[]}}',
      '{"type":"snapshot","revision":9.5,"data":{"items":[]}}',
      '{"type":"snapshot","revision":9,"data":{"items":[]},"extra":1}',
      '{"type":"snapshot","revision":9}',
      '{"type":"error","code":"","detail":"x"}',
      '{"type":"error","code":"unavailable"}',
    ];
    for (const frame of frames) {
      app.live.sendRaw(path, frame);
    }
    await app.settle();
    expect(app.select().data).toEqual({ ids: ["a"] });
    expect(app.live.isOpen(path)).toBe(true);

    // None of them advanced the revision: a snapshot just above the last good one still applies.
    app.live.push(path, { items: [] }, 6);
    await app.until(() => app.select().data?.ids.length === 0);
    expect(app.select().data).toEqual({ ids: [] });
  });

  it("drops an oversized frame before decoding it", async () => {
    const app = await loaded();
    const huge = JSON.stringify({
      type: "snapshot",
      revision: 50,
      data: { items: [], padding: "x".repeat(5 * 1024 * 1024) },
    });
    app.live.sendRaw(path, huge);
    await app.settle();
    expect(app.select().data).toEqual({ ids: ["a"] });
  });

  it("doesn't let a snapshot the feature schema refuses become the latest revision", async () => {
    const app = await loaded();
    app.live.push(path, { items: "nope" }, 100);
    await app.settle();
    expect(app.select().data).toEqual({ ids: ["a"] });

    app.live.push(path, { items: [{ id: "c" }] }, 7);
    await app.until(() => app.select().data?.ids[0] === "c");
    expect(app.select().data).toEqual({ ids: ["c"] });
  });

  it("sends data through the wire as JSON, as a server would", async () => {
    const app = setup();
    app.live.push(path, { items: [{ id: "a", ignored: undefined }] });
    app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().data !== undefined);
    expect(app.select().data).toEqual({ ids: ["a"] });
  });
});
