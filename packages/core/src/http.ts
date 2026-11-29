/**
 * Keel's RTK Query base query. Endpoints describe a request and a Zod schema;
 * this sends it to the app's own origin, parses the response with the schema,
 * and turns every failure into a serialisable `RequestError`.
 */
import type { BaseQueryFn } from "@reduxjs/toolkit/query";
import { z } from "zod";

import { type RequestError, requestError } from "./errors.ts";

export type { RequestError } from "./errors.ts";
export { isRequestError, requestError } from "./errors.ts";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** What an endpoint's `query` returns. */
export interface KeelRequest {
  /** A path on the app's origin, such as `/api/skills`. Encode segments with `encodeURIComponent`. */
  readonly path: string;
  readonly method?: HttpMethod;
  /** Query-string values. `undefined` values are left out. */
  readonly params?: Readonly<
    Record<string, string | number | boolean | undefined>
  >;
  /** Sent as JSON. */
  readonly body?: unknown;
  /**
   * Parses the response body. Required whenever the response has a body;
   * a response that doesn't match fails the request instead of being cast.
   */
  readonly schema?: z.ZodType;
  /**
   * Set to false for the few mutations that run before there is a session,
   * such as signing in. Every other mutation must carry the CSRF token.
   */
  readonly csrf?: false;
}

/** The part of the store's thunk `extra` that HTTP needs. */
export interface HttpExtra {
  readonly origin: string;
  readonly fetch: typeof globalThis.fetch;
}

export interface KeelBaseQueryOptions<State> {
  /** Reads the CSRF token to send on mutations. A mutation with no token fails with 401 without being sent. */
  readonly csrf?: (state: State) => string | null;
  /** The header the CSRF token is sent in. Defaults to `x-csrf-token`. */
  readonly csrfHeader?: string;
  /**
   * How many times to retry after a network failure (no response at all).
   * Defaults to 0. A retried mutation reuses its idempotency key.
   */
  readonly retries?: number;
  /** Delay before retry `attempt` (0-based). Defaults to 250 ms doubled each time. */
  readonly retryDelayMs?: (attempt: number) => number;
}

const problemSchema = z.object({
  code: z.string().optional(),
  detail: z.string().optional(),
  requestId: z.string().optional(),
});

function httpExtra(extra: unknown): HttpExtra {
  const value = extra as Partial<HttpExtra> | undefined;
  if (typeof value?.origin !== "string" || typeof value.fetch !== "function") {
    throw new Error(
      "keelBaseQuery needs the store's thunk extra to include `origin` and `fetch`.",
    );
  }
  return { origin: value.origin, fetch: value.fetch };
}

function requestUrl(origin: string, request: KeelRequest): URL {
  const url = new URL(request.path, origin);
  if (url.origin !== new URL(origin).origin) {
    throw new Error(`keelBaseQuery only sends requests to ${origin}.`);
  }
  for (const [key, value] of Object.entries(request.params ?? {})) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function failedResponse(
  response: Response,
  text: string,
  headerRequestId: string | null,
): RequestError {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  const problem = problemSchema.safeParse(body);
  const parsed = problem.success ? problem.data : {};
  return requestError(
    response.status,
    parsed.code ?? `HTTP_${response.status}`,
    parsed.detail ?? "",
    parsed.requestId ?? headerRequestId,
  );
}

function parsedBody(
  request: KeelRequest,
  response: Response,
  text: string,
  requestId: string | null,
): { data: unknown } | { error: RequestError } {
  if (text.length === 0) {
    return { data: undefined };
  }
  if (request.schema === undefined) {
    return {
      error: requestError(response.status, "NO_SCHEMA", "", requestId),
    };
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return {
      error: requestError(response.status, "INVALID_RESPONSE", "", requestId),
    };
  }
  const result = request.schema.safeParse(json);
  return result.success
    ? { data: result.data }
    : {
        error: requestError(response.status, "INVALID_RESPONSE", "", requestId),
      };
}

function requestHeaders<State>(
  method: HttpMethod,
  request: KeelRequest,
  options: KeelBaseQueryOptions<State>,
  state: unknown,
): Headers | RequestError {
  const headers = new Headers({ accept: "application/json" });
  if (method !== "GET") {
    // One key per call; retries reuse it, so the server can tell a retry from a second request.
    headers.set("idempotency-key", crypto.randomUUID());
    if (options.csrf && request.csrf !== false) {
      const token = options.csrf(state as State);
      if (token === null) {
        return requestError(401, "UNAUTHENTICATED");
      }
      headers.set(options.csrfHeader ?? "x-csrf-token", token);
    }
  }
  if (request.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return headers;
}

async function fetchWithRetries(
  send: () => Promise<Response>,
  signal: AbortSignal,
  retries: number,
  delay: (attempt: number) => number,
): Promise<Response | RequestError> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await send();
    } catch {
      if (signal.aborted) {
        return requestError(0, "ABORTED");
      }
      if (attempt >= retries) {
        return requestError(0, "NETWORK");
      }
      await wait(delay(attempt), signal);
    }
  }
}

/**
 * The base query for a Keel app's API:
 *
 * ```ts
 * export const api = createApi({ reducerPath: "api", baseQuery: keelBaseQuery(), endpoints: () => ({}) });
 * ```
 */
export function keelBaseQuery<State = unknown>(
  options: KeelBaseQueryOptions<State> = {},
): BaseQueryFn<KeelRequest, unknown, RequestError> {
  const retries = options.retries ?? 0;
  const delay =
    options.retryDelayMs ?? ((attempt: number): number => 250 * 2 ** attempt);

  return async (request, api) => {
    const extra = httpExtra(api.extra);
    const method = request.method ?? "GET";
    const url = requestUrl(extra.origin, request);
    const headers = requestHeaders(method, request, options, api.getState());
    if (!(headers instanceof Headers)) {
      return { error: headers };
    }
    const body =
      request.body === undefined ? {} : { body: JSON.stringify(request.body) };
    const response = await fetchWithRetries(
      () =>
        extra.fetch(url, {
          method,
          headers,
          ...body,
          credentials: "same-origin",
          signal: api.signal,
        }),
      api.signal,
      retries,
      delay,
    );
    if (!(response instanceof Response)) {
      return { error: response };
    }
    const headerRequestId = response.headers.get("x-request-id");
    const text = await response.text();
    if (!response.ok) {
      return { error: failedResponse(response, text, headerRequestId) };
    }
    return parsedBody(request, response, text, headerRequestId);
  };
}
