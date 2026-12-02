import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { unstable_startWorker } from "wrangler";

import { TEST_SECRETS } from "./database.ts";

const workerRoot = fileURLToPath(new URL("../..", import.meta.url).href);

/**
 * A real Worker in workerd, started by Wrangler's own programmatic API with
 * the same entry point, D1 migrations and Durable Object class as
 * `wrangler dev`. The state directory persists, so a test can stop the Worker
 * and start it again on the same data.
 *
 * Wrangler.jsonc can't be used as it is: its assets directory is the web
 * build, which a test run may not have yet. This writes the same bindings
 * with an empty assets directory, and the secrets a test needs.
 */
export interface TestWorker {
  /** `http://127.0.0.1:<port>`, the origin a browser would use. */
  origin: string;
  /** Where D1 and the objects keep their SQLite files. */
  stateDir: string;
  /** Stops the Worker. The state stays for a restart. */
  stop(): Promise<void>;
  /** Stops the Worker if it is running and deletes the state. */
  dispose(): Promise<void>;
}

export interface StartOptions {
  /** Reuse the state of an earlier run. Omit it for an empty one. */
  stateDir?: string;
  /** Extra variables, such as the failure switches. */
  vars?: Record<string, string>;
}

function writeConfig(dir: string, vars: Record<string, string>): string {
  mkdirSync(join(dir, "assets"), { recursive: true });
  const config = {
    name: "keel-notes-test",
    // The real Worker, wrapped with two test-only routes.
    main: join(workerRoot, "src/testing/entry.ts"),
    compatibility_date: "2026-11-29",
    assets: {
      directory: join(dir, "assets"),
      not_found_handling: "single-page-application",
      run_worker_first: ["/api/*"],
    },
    d1_databases: [
      {
        binding: "DB",
        database_name: "keel-notes",
        database_id: "00000000-0000-0000-0000-000000000000",
        migrations_dir: join(workerRoot, "migrations/d1/DB"),
      },
    ],
    r2_buckets: [
      { binding: "ATTACHMENTS", bucket_name: "keel-notes-attachments" },
    ],
    durable_objects: {
      bindings: [{ name: "NOTEBOOK", class_name: "NotebookObject" }],
    },
    queues: {
      producers: [{ binding: "EVENTS", queue: "keel-notes-events" }],
      consumers: [
        {
          queue: "keel-notes-events",
          max_batch_size: 10,
          max_batch_timeout: 1,
          max_retries: 10,
        },
      ],
    },
    migrations: [{ tag: "v1", new_sqlite_classes: ["NotebookObject"] }],
    vars: { ...TEST_SECRETS, ...vars },
  };
  const path = join(dir, "wrangler.json");
  writeFileSync(path, JSON.stringify(config));
  return path;
}

export async function startTestWorker(
  options: StartOptions = {},
): Promise<TestWorker> {
  const stateDir =
    options.stateDir ?? mkdtempSync(join(tmpdir(), "keel-notes-worker-"));
  const config = writeConfig(stateDir, options.vars ?? {});
  const persist = join(stateDir, "state");
  if (options.stateDir === undefined) {
    // The same migrations `npm run db:migrate` applies, to an empty D1.
    const wrangler = join(
      dirname(createRequire(import.meta.url).resolve("wrangler/package.json")),
      "bin",
      "wrangler.js",
    );
    execFileSync(
      process.execPath,
      [
        wrangler,
        "d1",
        "migrations",
        "apply",
        "DB",
        "--local",
        "--config",
        config,
        "--persist-to",
        persist,
      ],
      { cwd: workerRoot, stdio: "ignore" },
    );
  }
  const worker = await unstable_startWorker({
    config,
    dev: {
      server: { hostname: "127.0.0.1", port: 0 },
      inspector: false,
      persist,
      logLevel: "error",
    },
  });
  await worker.ready;
  const url = await worker.url;
  let running = true;
  const stop = async (): Promise<void> => {
    if (running) {
      running = false;
      await worker.dispose();
    }
  };
  return {
    origin: url.origin,
    stateDir,
    stop,
    async dispose(): Promise<void> {
      await stop();
      rmSync(stateDir, { recursive: true, force: true });
    },
  };
}

/** The SQLite file of the database or object under `state/v3/<kind>`, other than Miniflare's metadata. */
export function sqliteFiles(stateDir: string, kind: "d1" | "do"): string[] {
  const root = join(stateDir, "state", "v3", kind);
  const files: string[] = [];
  for (const folder of readdirSync(root)) {
    for (const file of readdirSync(join(root, folder))) {
      if (file.endsWith(".sqlite") && file !== "metadata.sqlite") {
        files.push(join(root, folder, file));
      }
    }
  }
  return files;
}

export interface ActivityLine {
  eventId: string;
  kind: string;
  noteId: string;
  title: string;
  actor: { userId: string; name: string };
  notebookRevision: number;
}

/** Rows of D1's SQLite file, read straight from disk. Read-only: a test never writes around the Worker. */
export function queryD1<T = Record<string, unknown>>(
  stateDir: string,
  sql: string,
  ...params: (string | number | null)[]
): T[] {
  const rows: T[] = [];
  for (const file of sqliteFiles(stateDir, "d1")) {
    const database = new DatabaseSync(file, { readOnly: true });
    try {
      rows.push(...(database.prepare(sql).all(...params) as T[]));
    } catch {
      // Not the database that holds this table.
    } finally {
      database.close();
    }
  }
  return rows;
}

/** Runs the dispatcher inside the Worker, as the cron sweep would, `offsetMs` into the future. */
export async function dispatch(
  worker: TestWorker,
  offsetMs = 0,
): Promise<{ status: number; text: string }> {
  const reply = await fetch(new URL("/__test/dispatch", worker.origin), {
    method: "POST",
    body: JSON.stringify({ offsetMs }),
  });
  return { status: reply.status, text: await reply.text() };
}

/** Runs the attachment sweep inside the Worker, as the cron would, `offsetMs` into the future. */
export async function reclaim(
  worker: TestWorker,
  offsetMs = 0,
): Promise<{ reclaimed: number }> {
  const reply = await fetch(new URL("/__test/reclaim", worker.origin), {
    method: "POST",
    body: JSON.stringify({ offsetMs }),
  });
  return (await reply.json()) as { reclaimed: number };
}

/** Every key in the attachment bucket, sorted. */
export async function objectKeys(worker: TestWorker): Promise<string[]> {
  const reply = await fetch(new URL("/__test/objects", worker.origin));
  return (await reply.json()) as string[];
}

/** Puts a body on the real queue exactly as given. */
export async function enqueue(
  worker: TestWorker,
  body: unknown,
): Promise<void> {
  const reply = await fetch(new URL("/__test/enqueue", worker.origin), {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (reply.status !== 204) {
    throw new Error(`enqueue failed: ${reply.status}`);
  }
}

/** Waits until `read` returns something other than undefined, or fails after `ms`. */
export async function eventually<T>(
  label: string,
  read: () => T | undefined,
  ms = 15_000,
): Promise<T> {
  const deadline = Date.now() + ms;
  for (;;) {
    const value = read();
    if (value !== undefined) {
      return value;
    }
    if (Date.now() > deadline) {
      throw new Error(`Timed out waiting for ${label}`);
    }
    await new Promise((done) => setTimeout(done, 100));
  }
}

/** The SHA-256 of some bytes, as 64 lowercase hex characters. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** A person's browser: cookies and CSRF token, speaking to the Worker over real HTTP. */
export class Person {
  cookie = "";
  csrf = "";
  userId = "";

  constructor(
    readonly worker: TestWorker,
    readonly name: string,
  ) {}

  get email(): string {
    return `${this.name.toLowerCase()}@example.test`;
  }

  async signUp(): Promise<void> {
    const reply = await this.send("POST", "/api/session/sign-up", {
      name: this.name,
      email: this.email,
      password: "correct horse battery",
    });
    this.keepSession(reply);
    const body = (await reply.json()) as {
      csrfToken: string;
      user: { id: string };
    };
    this.csrf = body.csrfToken;
    this.userId = body.user.id;
  }

  async signIn(): Promise<void> {
    const reply = await this.send("POST", "/api/session", {
      email: this.email,
      password: "correct horse battery",
    });
    this.keepSession(reply);
    this.csrf = ((await reply.json()) as { csrfToken: string }).csrfToken;
  }

  private keepSession(reply: Response): void {
    const cookies = reply.headers.getSetCookie();
    this.cookie = cookies.map((cookie) => cookie.split(";")[0]).join("; ");
  }

  async send(method: string, path: string, json?: unknown): Promise<Response> {
    const headers: Record<string, string> = { origin: this.worker.origin };
    if (this.cookie) {
      headers.cookie = this.cookie;
    }
    if (method !== "GET" && this.csrf) {
      headers["x-csrf-token"] = this.csrf;
    }
    if (method !== "GET") {
      headers["idempotency-key"] = crypto.randomUUID();
    }
    if (json !== undefined) {
      headers["content-type"] = "application/json";
    }
    return fetch(new URL(path, this.worker.origin), {
      method,
      headers,
      body: json === undefined ? undefined : JSON.stringify(json),
    });
  }

  /** The id of this person's personal notebook. */
  get notebookId(): string {
    return `personal-${this.userId}`;
  }

  async createNote(title: string, notebookId = this.notebookId): Promise<void> {
    const reply = await this.send(
      "POST",
      `/api/notebooks/${notebookId}/notes`,
      { title, body: "" },
    );
    if (reply.status !== 201) {
      throw new Error(`create note failed: ${reply.status}`);
    }
  }

  /** Creates a note and returns its id and revision. */
  async makeNote(
    title: string,
    notebookId = this.notebookId,
  ): Promise<{ noteId: string; revision: number; eventId: string }> {
    const reply = await this.send(
      "POST",
      `/api/notebooks/${notebookId}/notes`,
      { title, body: "" },
    );
    if (reply.status !== 201) {
      throw new Error(`create note failed: ${reply.status}`);
    }
    return (await reply.json()) as {
      noteId: string;
      revision: number;
      eventId: string;
    };
  }

  async renameNote(
    noteId: string,
    revision: number,
    title: string,
  ): Promise<{ revision: number; eventId: string }> {
    const reply = await this.send("POST", `/api/notes/${noteId}/rename`, {
      expectedRevision: revision,
      title,
    });
    if (reply.status !== 200) {
      throw new Error(`rename failed: ${reply.status}`);
    }
    return (await reply.json()) as { revision: number; eventId: string };
  }

  async archiveNote(
    noteId: string,
    revision: number,
  ): Promise<{ revision: number; eventId: string }> {
    const reply = await this.send("POST", `/api/notes/${noteId}/archive`, {
      expectedRevision: revision,
    });
    if (reply.status !== 200) {
      throw new Error(`archive failed: ${reply.status}`);
    }
    return (await reply.json()) as { revision: number; eventId: string };
  }

  /** The notebook's activity as this person reads it over HTTP. */
  async activity(
    notebookId = this.notebookId,
  ): Promise<{ status: number; items: ActivityLine[] }> {
    const reply = await this.send(
      "GET",
      `/api/notebooks/${notebookId}/activity`,
    );
    const body = (await reply.json()) as { items?: ActivityLine[] };
    return { status: reply.status, items: body.items ?? [] };
  }

  async notebooks(): Promise<
    { id: string; revision: number; personal: boolean }[]
  > {
    const reply = await this.send("GET", "/api/notebooks");
    return ((await reply.json()) as { items: never[] }).items;
  }

  async membersRevision(notebookId: string): Promise<number> {
    const reply = await this.send(
      "GET",
      `/api/notebooks/${notebookId}/members`,
    );
    return ((await reply.json()) as { membersRevision: number })
      .membersRevision;
  }

  async share(notebookId: string, with_: Person): Promise<void> {
    const reply = await this.send(
      "POST",
      `/api/notebooks/${notebookId}/members`,
      {
        email: with_.email,
        expectedRevision: await this.membersRevision(notebookId),
      },
    );
    if (reply.status !== 200) {
      throw new Error(`share failed: ${reply.status}`);
    }
  }

  /** Removes a member. Returns the committed receipt's revision, or the failing status. */
  async remove(notebookId: string, who: Person): Promise<Response> {
    return this.send(
      "POST",
      `/api/notebooks/${notebookId}/members/${who.userId}/remove`,
      { expectedRevision: await this.membersRevision(notebookId) },
    );
  }

  /**
   * Creates a personal access token over HTTP, as the settings page does, and
   * returns what the Worker answered. The secret is in `token`, this once.
   */
  async createToken(
    options: {
      name?: string;
      scopes?: string[];
      expiresInDays?: number;
      commandId?: string;
    } = {},
  ): Promise<{ id: string; token: string }> {
    const commandId = options.commandId ?? crypto.randomUUID();
    const reply = await fetch(
      new URL("/api/access-tokens", this.worker.origin),
      {
        method: "POST",
        headers: {
          origin: this.worker.origin,
          cookie: this.cookie,
          "x-csrf-token": this.csrf,
          "idempotency-key": commandId,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: options.name ?? "A test token",
          scopes: options.scopes ?? ["notes:read", "notes:write"],
          expiresInDays: options.expiresInDays ?? 30,
        }),
      },
    );
    if (reply.status !== 201) {
      throw new Error(`create token failed: ${reply.status}`);
    }
    return (await reply.json()) as { id: string; token: string };
  }

  /**
   * Reserves room for `bytes` on a note: the declared size and SHA-256 are the
   * bytes' own unless `declare` says otherwise. Returns the raw reply.
   */
  async reserve(
    noteId: string,
    bytes: Uint8Array,
    options: {
      fileName?: string;
      contentType?: string;
      commandId?: string;
      declare?: { size?: number; sha256?: string };
    } = {},
  ): Promise<Response> {
    return fetch(
      new URL(`/api/notes/${noteId}/attachments`, this.worker.origin),
      {
        method: "POST",
        headers: {
          origin: this.worker.origin,
          cookie: this.cookie,
          "x-csrf-token": this.csrf,
          "idempotency-key": options.commandId ?? crypto.randomUUID(),
          "content-type": "application/json",
        },
        body: JSON.stringify({
          fileName: options.fileName ?? "data.bin",
          contentType: options.contentType ?? "application/octet-stream",
          size: options.declare?.size ?? bytes.byteLength,
          sha256: options.declare?.sha256 ?? (await sha256Hex(bytes)),
        }),
      },
    );
  }

  /** Sends bytes to an upload path with `PUT`, as the browser does. */
  async upload(path: string, bytes: Uint8Array): Promise<Response> {
    return fetch(new URL(path, this.worker.origin), {
      method: "PUT",
      headers: {
        origin: this.worker.origin,
        cookie: this.cookie,
        "x-csrf-token": this.csrf,
        "content-type": "application/octet-stream",
      },
      body: bytes,
    });
  }

  async finalise(attachmentId: string, commandId?: string): Promise<Response> {
    return fetch(
      new URL(`/api/attachments/${attachmentId}/finalise`, this.worker.origin),
      {
        method: "POST",
        headers: {
          origin: this.worker.origin,
          cookie: this.cookie,
          "x-csrf-token": this.csrf,
          "idempotency-key": commandId ?? crypto.randomUUID(),
        },
      },
    );
  }

  /** `GET`s an attachment's bytes with this person's cookie. */
  async download(attachmentId: string): Promise<Response> {
    return this.send("GET", `/api/attachments/${attachmentId}/content`);
  }

  /** A note's attachment list as this person reads it. */
  async attachments(
    noteId: string,
  ): Promise<{ status: number; items: { id: string; fileName: string }[] }> {
    const reply = await this.send("GET", `/api/notes/${noteId}/attachments`);
    const body = (await reply.json()) as {
      items?: { id: string; fileName: string }[];
    };
    return { status: reply.status, items: body.items ?? [] };
  }

  /** Opens the notebook's live socket as this person, as a browser would. */
  openLive(notebookId: string, options: { origin?: string } = {}): LiveProbe {
    return new LiveProbe(
      new URL(`/api/notebooks/${notebookId}/live`, this.worker.origin),
      { cookie: this.cookie, origin: options.origin ?? this.worker.origin },
    );
  }
}

/** One live socket, recording what arrived in order. */
export class LiveProbe {
  readonly frames: {
    revision: number;
    titles: string[];
    /** The id of the public event the snapshot carried, or null. */
    eventId: string | null;
    /** The event exactly as it arrived. */
    event: Record<string, unknown> | null;
  }[] = [];
  closed: { code: number } | undefined;
  private readonly socket: WebSocket;
  private readonly opened: Promise<void>;
  private waiters: (() => void)[] = [];

  constructor(url: URL, headers: Record<string, string>) {
    url.protocol = "ws:";
    // Node's WebSocket takes headers as a second argument, which a browser's doesn't.
    const Socket = WebSocket as unknown as new (
      url: string,
      options: { headers: Record<string, string> },
    ) => WebSocket;
    this.socket = new Socket(url.toString(), { headers });
    this.opened = new Promise((resolve) => {
      this.socket.addEventListener("open", () => resolve());
      this.socket.addEventListener("error", () => {
        // Node reports a refused handshake as an error with no close event. A browser says 1006.
        this.closed ??= { code: 1006 };
        this.wake();
        resolve();
      });
    });
    this.socket.addEventListener("message", (event) => {
      const frame = JSON.parse(String(event.data)) as {
        type: string;
        revision: number;
        data: {
          notes: { items: { title: string }[] };
          lastEvent: Record<string, unknown> | null;
        };
      };
      if (frame.type === "snapshot") {
        this.frames.push({
          revision: frame.revision,
          titles: frame.data.notes.items.map((item) => item.title),
          eventId: (frame.data.lastEvent?.id as string | undefined) ?? null,
          event: frame.data.lastEvent,
        });
      }
      this.wake();
    });
    this.socket.addEventListener("close", (event) => {
      this.closed = { code: event.code };
      this.wake();
    });
  }

  private wake(): void {
    for (const waiter of this.waiters.splice(0)) {
      waiter();
    }
  }

  /** Sends the refresh request the client sends when it opens. */
  async ask(): Promise<void> {
    await this.opened;
    if (this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: "more", cursor: "*" }));
    }
  }

  sendRaw(data: string | Uint8Array): void {
    this.socket.send(data);
  }

  get last(): (typeof this.frames)[number] | undefined {
    return this.frames.at(-1);
  }

  /** Resolves once `condition` holds, checked after every frame and close. */
  async until(condition: () => boolean, label: string): Promise<void> {
    const deadline = Date.now() + 10_000;
    while (!condition()) {
      if (Date.now() > deadline) {
        throw new Error(`Timed out waiting for ${label}`);
      }
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 100);
      });
    }
  }

  close(): void {
    this.socket.close();
  }
}
