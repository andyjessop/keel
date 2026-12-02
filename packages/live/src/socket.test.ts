/**
 * Runs the real client over a real WebSocket against a small publisher built
 * with `@keel/live/server`, the way a Durable Object would publish.
 */
import type { AddressInfo } from "node:net";
import { keelBaseQuery } from "@keel/core/http";
import { configureStore } from "@reduxjs/toolkit";
import { createApi } from "@reduxjs/toolkit/query";
import { afterEach, describe, expect, it } from "vitest";
import { type RawData, WebSocket, WebSocketServer } from "ws";
import { z } from "zod";

import { createLiveClient, liveQuery } from "./client.ts";
import {
  encodeLiveError,
  encodeLiveSnapshotFrame,
  LIVE_CLOSE,
  parseLiveClientFrame,
} from "./server.ts";

const noteListSchema = z.strictObject({
  items: z.array(z.strictObject({ id: z.string(), title: z.string().min(1) })),
});
type NoteList = z.infer<typeof noteListSchema>;

/** A publisher for one resource: a revision, some data, and the sockets watching it. */
async function startPublisher() {
  const server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
  await new Promise((resolve) => server.once("listening", resolve));
  const sockets = new Set<WebSocket>();
  const state = {
    revision: 0,
    data: { items: [] } as NoteList,
    refresh: 0,
    ignored: 0,
    connections: 0,
    refuseWith: null as number | null,
  };
  const publish = (socket: WebSocket): void => {
    socket.send(
      encodeLiveSnapshotFrame(noteListSchema, state.revision, state.data),
    );
  };
  server.on("connection", (socket) => {
    state.connections += 1;
    if (state.refuseWith !== null) {
      socket.close(state.refuseWith, "refused");
      return;
    }
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
    socket.on("message", (data: RawData, isBinary: boolean) => {
      // The same line a Durable Object's webSocketMessage would use.
      if (isBinary || parseLiveClientFrame(data)?.type !== "more") {
        state.ignored += 1;
        return;
      }
      state.refresh += 1;
      publish(socket);
    });
  });
  return {
    state,
    sockets,
    origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    update(data: NoteList) {
      state.revision += 1;
      state.data = data;
      for (const socket of sockets) {
        publish(socket);
      }
    },
    sendToAll(text: string) {
      for (const socket of sockets) {
        socket.send(text);
      }
    },
    close: () =>
      new Promise<void>((resolve) => {
        for (const client of server.clients) {
          client.terminate();
        }
        server.close(() => resolve());
      }),
  };
}

function startClient(origin: string) {
  const api = createApi({
    reducerPath: "api",
    baseQuery: keelBaseQuery(),
    keepUnusedDataFor: 0,
    endpoints: () => ({}),
  });
  const liveApi = api.injectEndpoints({
    endpoints: (build) => ({
      liveNotes: build.query<string[], void>(
        liveQuery(api, "/v1/live/notes", noteListSchema, {
          transform: (body) => body.items.map((note) => note.title),
        }),
      ),
    }),
  });
  const store = configureStore({
    reducer: { api: api.reducer },
    middleware: (getDefault) =>
      getDefault({
        thunk: {
          extraArgument: {
            origin,
            fetch,
            live: createLiveClient(
              WebSocket as unknown as typeof globalThis.WebSocket,
            ),
          },
        },
      }).concat(api.middleware),
  });
  const select = () => liveApi.endpoints.liveNotes.select()(store.getState());
  const subscription = store.dispatch(liveApi.endpoints.liveNotes.initiate());
  return { select, unsubscribe: () => subscription.unsubscribe() };
}

async function until(predicate: () => boolean, ms = 3000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!predicate() && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  if (!predicate()) {
    throw new Error("Timed out waiting for the condition.");
  }
}

const settle = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 50));

const cleanup: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const fn of cleanup.splice(0)) {
    await fn();
  }
});

async function connected() {
  const publisher = await startPublisher();
  cleanup.push(publisher.close);
  const client = startClient(publisher.origin);
  cleanup.push(client.unsubscribe);
  return { publisher, client };
}

describe("real client against a publisher built with @keel/live/server", () => {
  it("asks for a snapshot on open, then follows each revision", async () => {
    const { publisher, client } = await connected();
    publisher.update({ items: [{ id: "a", title: "First" }] });
    await until(() => client.select().data?.length === 1);
    expect(client.select().data).toEqual(["First"]);
    expect(publisher.state.refresh).toBe(1);

    publisher.update({
      items: [
        { id: "a", title: "First" },
        { id: "b", title: "Second" },
      ],
    });
    await until(() => client.select().data?.length === 2);
    expect(client.select().data).toEqual(["First", "Second"]);
  });

  it("ignores stale and malformed frames from the server", async () => {
    const { publisher, client } = await connected();
    publisher.update({ items: [{ id: "a", title: "First" }] });
    publisher.update({ items: [{ id: "a", title: "Second" }] });
    await until(() => client.select().data?.[0] === "Second");

    publisher.sendToAll(
      JSON.stringify({
        type: "snapshot",
        revision: 1,
        data: { items: [{ id: "a", title: "Stale" }] },
      }),
    );
    publisher.sendToAll("not json");
    publisher.sendToAll('{"type":"more","cursor":"*"}');
    publisher.sendToAll(
      '{"type":"snapshot","revision":99,"data":{"items":[]},"owner":"x"}',
    );
    publisher.sendToAll(
      '{"type":"snapshot","revision":99,"data":{"items":[{"id":"z","title":""}]}}',
    );
    await settle();
    expect(client.select().data).toEqual(["Second"]);

    publisher.update({ items: [{ id: "a", title: "Third" }] });
    await until(() => client.select().data?.[0] === "Third");
  });

  it("reconnects after a drop and receives the current snapshot", async () => {
    const { publisher, client } = await connected();
    publisher.update({ items: [{ id: "a", title: "First" }] });
    await until(() => client.select().data?.[0] === "First");

    publisher.state.data = { items: [{ id: "a", title: "While away" }] };
    publisher.state.revision += 1;
    for (const socket of [...publisher.sockets]) {
      socket.terminate();
    }
    await until(() => client.select().data?.[0] === "While away", 5000);
    expect(publisher.state.connections).toBe(2);
  });

  it("turns a terminal close code into an error", async () => {
    const { publisher, client } = await connected();
    publisher.update({ items: [{ id: "a", title: "First" }] });
    await until(() => client.select().data !== undefined);

    publisher.state.refuseWith = LIVE_CLOSE.forbidden;
    for (const socket of [...publisher.sockets]) {
      socket.close(LIVE_CLOSE.forbidden, "forbidden");
    }
    await until(() => client.select().isError);
    expect(client.select().error).toMatchObject({ status: 403 });
  });

  it("closes the socket when the last subscriber leaves", async () => {
    const { publisher, client } = await connected();
    await until(() => publisher.sockets.size === 1);
    client.unsubscribe();
    await until(() => publisher.sockets.size === 0);
  });
});

describe("publisher against frames from a client", () => {
  it("acts only on a well-formed refresh", async () => {
    const publisher = await startPublisher();
    cleanup.push(publisher.close);
    publisher.update({ items: [{ id: "a", title: "First" }] });

    const raw = new WebSocket(publisher.origin.replace("http", "ws"));
    const received: string[] = [];
    raw.on("message", (data) => received.push(String(data)));
    await new Promise((resolve) => raw.once("open", resolve));

    raw.send('{"type":"more","cursor":"next"}');
    raw.send('{"type":"more","cursor":"*","extra":1}');
    raw.send(
      JSON.stringify({ type: "snapshot", revision: 9, data: { items: [] } }),
    );
    raw.send(encodeLiveError("forbidden", "A client may not send this."));
    raw.send("{");
    raw.send(Buffer.from('{"type":"more","cursor":"*"}'), { binary: true });
    raw.send(
      JSON.stringify({ type: "more", cursor: "*", pad: "x".repeat(2000) }),
    );
    await settle();
    expect(received).toEqual([]);
    expect(publisher.state.refresh).toBe(0);
    expect(publisher.state.revision).toBe(1);

    raw.send('{"type":"more","cursor":"*"}');
    await until(() => received.length === 1);
    expect(JSON.parse(received[0] ?? "")).toEqual({
      type: "snapshot",
      revision: 1,
      data: { items: [{ id: "a", title: "First" }] },
    });
    raw.close();
  });
});
