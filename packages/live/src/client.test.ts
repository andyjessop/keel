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
  return { live, liveApi, store, select, until };
}

describe("liveQuery", () => {
  it("resolves with the first snapshot and follows later ones", async () => {
    const app = setup();
    app.live.push("/v1/live/notes", { items: [{ id: "a" }] });
    const sub = app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().data !== undefined);
    expect(app.select().data).toEqual({ ids: ["a"] });

    app.live.push("/v1/live/notes", { items: [{ id: "a" }, { id: "b" }] });
    await app.until(() => app.select().data?.ids.length === 2);
    expect(app.select().data).toEqual({ ids: ["a", "b"] });

    sub.unsubscribe();
    await app.until(() => !app.live.isOpen("/v1/live/notes"));
    expect(app.live.isOpen("/v1/live/notes")).toBe(false);
  });

  it("fails a snapshot that doesn't match the schema", async () => {
    const app = setup();
    app.live.push("/v1/live/notes", { items: "nope" });
    app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().isError);
    expect(app.select().error).toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("reports a terminal close as a 404 error, even after data loaded", async () => {
    const app = setup();
    app.live.push("/v1/live/notes", { items: [{ id: "a" }] });
    app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().data !== undefined);

    app.live.close("/v1/live/notes", 4004);
    await app.until(() => app.select().isError);
    expect(app.select().error).toMatchObject({ status: 404 });
  });

  it("reconnects after a drop and keeps following", async () => {
    const app = setup();
    app.live.push("/v1/live/notes", { items: [{ id: "a" }] });
    app.store.dispatch(app.liveApi.endpoints.liveNotes.initiate());
    await app.until(() => app.select().data !== undefined);

    app.live.close("/v1/live/notes", 1006);
    await app.until(() => app.live.isOpen("/v1/live/notes"));
    expect(app.live.isOpen("/v1/live/notes")).toBe(true);
    app.live.push("/v1/live/notes", { items: [] });
    await app.until(() => app.select().data?.ids.length === 0);
    expect(app.select().data).toEqual({ ids: [] });
  });
});
