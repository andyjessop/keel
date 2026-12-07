import type { OpenAPIHono } from "@hono/zod-openapi";

import type { AppEnv, Bindings } from "../env.ts";

export interface Reply {
  status: number;
  headers: Headers;
  setCookies: string[];
  /** The parsed JSON body, or undefined for an empty one. */
  body: unknown;
  /** Shorthand for a problem body's code. */
  code: string | undefined;
}

export interface Send {
  json?: unknown;
  headers?: Record<string, string>;
  /** The CSRF token to send. Defaults to the one the last session call returned. */
  csrf?: string | null;
  /** The idempotency key to send. */
  key?: string;
  /** The Origin to send. Defaults to the browser's own origin. */
  origin?: string | null;
}

/**
 * A browser-shaped client over `app.request`: it keeps cookies, sends the
 * Origin a browser would, and remembers the CSRF token the session returned.
 * Each instance is one person's browser.
 */
export class TestBrowser {
  readonly cookies = new Map<string, string>();
  /** Work the app handed to `waitUntil`, such as notifications. Await `settled()` to see its effects. */
  private readonly background: Promise<unknown>[] = [];
  csrfToken: string | null = null;

  constructor(
    private readonly app: OpenAPIHono<AppEnv>,
    private readonly env: Bindings,
    readonly origin = "http://localhost:8787",
  ) {}

  private headersFor(method: string, options: Send): Headers {
    const headers = new Headers(options.headers);
    if (this.cookies.size > 0) {
      headers.set(
        "cookie",
        [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
      );
    }
    const origin = options.origin === undefined ? this.origin : options.origin;
    const csrf = options.csrf === undefined ? this.csrfToken : options.csrf;
    const unsafe = method !== "GET";
    if (unsafe && origin !== null) {
      headers.set("origin", origin);
    }
    if (unsafe && csrf !== null) {
      headers.set("x-csrf-token", csrf);
    }
    if (options.key) {
      headers.set("idempotency-key", options.key);
    }
    if (options.json !== undefined) {
      headers.set("content-type", "application/json");
    }
    return headers;
  }

  async send(method: string, path: string, options: Send = {}): Promise<Reply> {
    const headers = this.headersFor(method, options);
    const response = await this.app.request(
      new URL(path, this.origin).href,
      {
        method,
        headers,
        body:
          options.json === undefined ? undefined : JSON.stringify(options.json),
      },
      this.env,
      {
        waitUntil: (work: Promise<unknown>) => {
          this.background.push(work);
        },
        passThroughOnException: () => undefined,
        props: {},
      } as ExecutionContext,
    );
    const setCookies = response.headers.getSetCookie();
    this.storeCookies(setCookies);
    const text = await response.text();
    const body = text ? (JSON.parse(text) as unknown) : undefined;
    return {
      status: response.status,
      headers: response.headers,
      setCookies,
      body,
      code: (body as { code?: string } | undefined)?.code,
    };
  }

  /** Waits for everything the app did after responding. */
  async settled(): Promise<void> {
    await Promise.allSettled(this.background.splice(0));
  }

  /** Keeps cookies the server set and forgets the ones it cleared. */
  private storeCookies(setCookies: string[]): void {
    for (const cookie of setCookies) {
      const [pair = "", ...attributes] = cookie.split(";");
      const [name = "", ...value] = pair.split("=");
      const cleared =
        value.join("=") === "" ||
        attributes.some((attribute) => /^\s*max-age=0/i.test(attribute));
      if (cleared) {
        this.cookies.delete(name.trim());
      } else {
        this.cookies.set(name.trim(), value.join("="));
      }
    }
  }

  get(path: string, options?: Send): Promise<Reply> {
    return this.send("GET", path, options);
  }

  post(path: string, options?: Send): Promise<Reply> {
    return this.send("POST", path, options);
  }

  /** Signs up and keeps the session cookie and CSRF token. */
  async signUp(
    name: string,
    email: string,
    password = "correct horse",
  ): Promise<Reply> {
    const reply = await this.post("/api/session/sign-up", {
      json: { name, email, password },
    });
    this.csrfToken =
      (reply.body as { csrfToken?: string } | undefined)?.csrfToken ?? null;
    return reply;
  }

  async signIn(email: string, password = "correct horse"): Promise<Reply> {
    const reply = await this.post("/api/session", {
      json: { email, password },
    });
    this.csrfToken =
      (reply.body as { csrfToken?: string } | undefined)?.csrfToken ?? null;
    return reply;
  }
}
