/** Test support: a stand-in server and a throwaway place for the sign-in. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { onTestFinished } from "vitest";

import type { Server } from "./api.ts";
import { type SessionStore, sessionStore } from "./store.ts";

export const ORIGIN = "http://127.0.0.1:8787";

export interface Sent {
  method: string;
  path: string;
  headers: Headers;
  body: unknown;
}

type Answer = Response | "unreachable";

export const json = (body: unknown, status = 200): Response =>
  Response.json(body, { status });

export const empty = (): Response => new Response(null, { status: 204 });

export const problem = (
  status: number,
  code: string,
  detail: string,
): Response =>
  new Response(
    JSON.stringify({
      type: "about:blank",
      title: code,
      status,
      code,
      detail,
      requestId: "req-1",
    }),
    { status, headers: { "content-type": "application/problem+json" } },
  );

export const ada = json.bind(null, {
  user: { id: "u1", name: "Ada" },
  csrfToken: "csrf-1",
});

/**
 * A server that gives the listed answers in order, keyed by method and path,
 * and records what it was sent. An unlisted request fails the test.
 */
export function fakeServer(answers: Record<string, Answer[]>): {
  server: Server;
  sent: Sent[];
} {
  const sent: Sent[] = [];
  const fetch = (
    input: Parameters<typeof globalThis.fetch>[0],
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    const path = `${url.pathname}${url.search}`;
    sent.push({
      method,
      path,
      headers: new Headers(init?.headers),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const answer = answers[`${method} ${path}`]?.shift();
    if (answer === undefined) {
      throw new Error(`The test did not expect ${method} ${path}.`);
    }
    return answer === "unreachable"
      ? Promise.reject(new TypeError("fetch failed"))
      : Promise.resolve(answer);
  };
  return { server: { origin: ORIGIN, fetch }, sent };
}

/** A session store in an empty directory that is removed after the test. */
export async function temporaryStore(token?: string): Promise<SessionStore> {
  const root = await mkdtemp(join(tmpdir(), "keel-notes-cli-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const store = sessionStore(join(root, "keel-notes"));
  if (token) {
    await store.write({ url: ORIGIN, token });
  }
  return store;
}
