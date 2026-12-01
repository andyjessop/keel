/**
 * A development-only server for the notes example, run inside Vite. It keeps
 * notes in memory, answers the HTTP API, and serves the live notes socket,
 * so the example can be used in a browser. Sign in with any email and the
 * password "keel". Never deploy this.
 */
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

import {
  encodeLiveSnapshot,
  LIVE_CLOSE,
  parseLiveWireFrame,
} from "@keel/live/wire";
import type { Plugin } from "vite";
import { type WebSocket, WebSocketServer } from "ws";

interface Note {
  id: string;
  title: string;
  body: string;
  updatedAt: string;
}

const notes = new Map<string, Note>([
  [
    "n1",
    {
      id: "n1",
      title: "Apples",
      body: "Pick some from the orchard.",
      updatedAt: "2026-11-01T10:00:00Z",
    },
  ],
  [
    "n2",
    {
      id: "n2",
      title: "Shopping",
      body: "Milk, bread, eggs.",
      updatedAt: "2026-11-02T10:00:00Z",
    },
  ],
]);
const CSRF = "dev-csrf";
let signedIn = false;
let revision = 1;
const sockets = new Set<WebSocket>();

const session = () => ({ user: { id: "u1", name: "Ada" }, csrfToken: CSRF });
const snapshot = () =>
  encodeLiveSnapshot(revision, { items: [...notes.values()] });

function send(res: ServerResponse, status: number, body?: unknown): void {
  res.statusCode = status;
  res.setHeader(
    "content-type",
    status >= 400 ? "application/problem+json" : "application/json",
  );
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

const problem = (status: number, code: string, detail: string) => ({
  type: "about:blank",
  title: code,
  status,
  code,
  detail,
  requestId: randomUUID(),
});

async function readJson(
  req: IncomingMessage,
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.from(chunk));
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

function broadcast(): void {
  revision += 1;
  for (const socket of sockets) {
    socket.send(snapshot());
  }
}

async function handleSession(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  if (req.method === "GET") {
    signedIn
      ? send(res, 200, session())
      : send(res, 401, problem(401, "UNAUTHENTICATED", ""));
    return;
  }
  if (req.method === "DELETE") {
    if (req.headers["x-csrf-token"] !== CSRF) {
      send(res, 403, problem(403, "CSRF", ""));
      return;
    }
    signedIn = false;
    send(res, 204);
    return;
  }
  const body = await readJson(req);
  if (body.password !== "keel") {
    send(
      res,
      401,
      problem(401, "BAD_CREDENTIALS", "That email and password don't match."),
    );
    return;
  }
  signedIn = true;
  send(res, 200, session());
}

async function handleNotes(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
): Promise<void> {
  if (req.method !== "GET" && req.headers["x-csrf-token"] !== CSRF) {
    send(res, 403, problem(403, "CSRF", ""));
    return;
  }
  if (path === "/api/notes" && req.method === "POST") {
    const body = await readJson(req);
    const note: Note = {
      id: randomUUID().slice(0, 8),
      title: String(body.title ?? ""),
      body: String(body.body ?? ""),
      updatedAt: new Date().toISOString(),
    };
    notes.set(note.id, note);
    broadcast();
    send(res, 201, note);
    return;
  }
  const archive = /^\/api\/notes\/([^/]+)\/archive$/.exec(path);
  if (archive && req.method === "POST") {
    notes.delete(decodeURIComponent(archive[1] ?? ""));
    broadcast();
    send(res, 204);
    return;
  }
  send(res, 404, problem(404, "NOT_FOUND", ""));
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<boolean> {
  const path = new URL(req.url ?? "/", "http://localhost").pathname;
  if (path === "/api/session") {
    await handleSession(req, res);
    return true;
  }
  if (path.startsWith("/api/")) {
    await handleNotes(req, res, path);
    return true;
  }
  return false;
}

export function devServer(): Plugin {
  return {
    name: "notes-dev-server",
    configureServer(server) {
      const wss = new WebSocketServer({ noServer: true });
      server.httpServer?.on("upgrade", (req, socket, head) => {
        if (req.url !== "/v1/live/notes") {
          return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          if (!signedIn) {
            ws.close(LIVE_CLOSE.unauthenticated, "unauthenticated");
            return;
          }
          sockets.add(ws);
          ws.on("message", (data) => {
            if (parseLiveWireFrame(String(data))?.type === "more") {
              ws.send(snapshot());
            }
          });
          ws.on("close", () => sockets.delete(ws));
        });
      });
      server.middlewares.use((req, res, next) => {
        handle(req, res).then(
          (handled) => (handled ? undefined : next()),
          next,
        );
      });
    },
  };
}
