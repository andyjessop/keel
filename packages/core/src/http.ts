/**
 * Keel's RTK Query base query. Endpoints describe a request and what a
 * success looks like (a Zod schema, or an explicitly empty body); this sends
 * it to the app's own origin, checks the response against that, and turns every
 * failure into a serialisable `RequestError`. Failure bodies are read as
 * RFC 9457 problem documents (`application/problem+json`).
 */
import type { BaseQueryFn } from "@reduxjs/toolkit/query";
import { z } from "zod";

import { type RequestError, requestError } from "./errors.ts";

export type { RequestError } from "./errors.ts";
export { isRequestError, requestError } from "./errors.ts";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** The mutation key a new intent gets. Keep it, and pass it again, only to replay that same intent. */
export function newCommandId(): string {
  return crypto.randomUUID();
}

interface KeelRequestBase {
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
   * Sent as the request's bytes, with `Content-Type: application/octet-stream`
   * and the length the browser knows for a `Blob` or a `File`, instead of a
   * JSON body. For an upload to a route that streams its body (`PUT` to
   * attachment content in Notes). It takes the same CSRF token and
   * idempotency key as any mutation, and a retry inside the call sends the
   * same blob again. Use either `body` or `bytes`, not both.
   */
  readonly bytes?: Blob;
  /**
   * The command identity of a mutation, sent as its `idempotency-key`. Leave it
   * out for a new intent: the base query then makes a fresh key for this call.
   * Pass the key of an earlier call only to replay that same intent after its
   * outcome was uncertain, so the server can answer with the original result
   * instead of doing the work twice. Ignored on a GET.
   */
  readonly commandId?: string;
  /**
   * Set to false for the few mutations that run before there is a session,
   * such as signing in. Every other mutation must carry the CSRF token.
   */
  readonly csrf?: false;
}

/** A success that has a body: it is parsed with the schema, and a missing or different body fails. */
interface ExpectsBody {
  readonly schema: z.ZodType;
  readonly empty?: never;
}

/** A success that has no body, such as a 204: a body that does arrive fails. */
interface ExpectsNoBody {
  readonly empty: true;
  readonly schema?: never;
}

/**
 * What an endpoint's `query` returns. Every request says what its success
 * looks like, either `schema` or `empty: true`, so a body that is missing
 * and a body that was never expected are different failures.
 */
export type KeelRequest = KeelRequestBase & (ExpectsBody | ExpectsNoBody);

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

const PROBLEM_MEDIA_TYPE = "application/problem+json";

/**
 * An RFC 9457 problem document as far as the client reads it. Every member is
 * optional here, because a gateway or a proxy may send a thinner one than the
 * app's own server; `code` and `requestId` are what Keel apps rely on.
 */
const problemSchema = z.looseObject({
  type: z.string().optional(),
  title: z.string().optional(),
  status: z.number().optional(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  code: z.string().min(1).optional(),
  requestId: z.string().min(1).optional(),
});

function isProblemResponse(response: Response): boolean {
  const type = response.headers.get("content-type") ?? "";
  return type.split(";")[0]?.trim().toLowerCase() === PROBLEM_MEDIA_TYPE;
}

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

/**
 * Reads a non-2xx response. Only an `application/problem+json` body is
 * trusted for a code, a sentence and a request id. Any other body (an HTML
 * error page from a proxy, say) is never read for text a person could see,
 * so the app shows its own fallback copy.
 */
function failedResponse(
  response: Response,
  text: string,
  headerRequestId: string | null,
): RequestError {
  const fallbackCode = `HTTP_${response.status}`;
  if (!isProblemResponse(response)) {
    return requestError(response.status, fallbackCode, "", headerRequestId);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  const problem = problemSchema.safeParse(body);
  if (!problem.success) {
    return requestError(
      response.status,
      "INVALID_PROBLEM",
      "",
      headerRequestId,
    );
  }
  return requestError(
    response.status,
    problem.data.code ?? fallbackCode,
    problem.data.detail ?? "",
    problem.data.requestId ?? headerRequestId,
  );
}

function parsedBody(
  request: KeelRequest,
  response: Response,
  text: string,
  requestId: string | null,
): { data: unknown } | { error: RequestError } {
  const fail = (code: string): { error: RequestError } => ({
    error: requestError(response.status, code, "", requestId),
  });
  if (request.schema === undefined) {
    // The endpoint said the success is empty.
    return text.length === 0 ? { data: undefined } : fail("UNEXPECTED_BODY");
  }
  if (text.length === 0) {
    return fail("EMPTY_RESPONSE");
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail("INVALID_RESPONSE");
  }
  const result = request.schema.safeParse(json);
  return result.success ? { data: result.data } : fail("INVALID_RESPONSE");
}

function requestHeaders<State>(
  method: HttpMethod,
  request: KeelRequest,
  options: KeelBaseQueryOptions<State>,
  state: unknown,
): Headers | RequestError {
  const headers = new Headers({ accept: "application/json" });
  if (method !== "GET") {
    // A new intent gets a fresh key. Network retries inside this call, and a
    // replay the caller asks for with `commandId`, reuse the key, so the
    // server can tell a retry from a second request.
    headers.set("idempotency-key", request.commandId ?? newCommandId());
    if (options.csrf && request.csrf !== false) {
      const token = options.csrf(state as State);
      if (token === null) {
        return requestError(401, "UNAUTHENTICATED");
      }
      headers.set(options.csrfHeader ?? "x-csrf-token", token);
    }
  }
  if (request.bytes !== undefined) {
    headers.set("content-type", "application/octet-stream");
  } else if (request.body !== undefined) {
    headers.set("content-type", "application/json");
  }
  return headers;
}

/** What goes in the request's body: the bytes, the JSON, nothing, or the mistake of asking for both. */
function requestBody(
  request: KeelRequest,
): { body?: BodyInit } | { error: RequestError } {
  if (request.bytes !== undefined) {
    return request.body === undefined
      ? { body: request.bytes }
      : { error: requestError(0, "AMBIGUOUS_BODY") };
  }
  return request.body === undefined
    ? {}
    : { body: JSON.stringify(request.body) };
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
    // Types forbid this, but an endpoint written in JavaScript could still send neither.
    if (request.schema === undefined && request.empty !== true) {
      return { error: requestError(0, "NO_SCHEMA") };
    }
    const url = requestUrl(extra.origin, request);
    const headers = requestHeaders(method, request, options, api.getState());
    if (!(headers instanceof Headers)) {
      return { error: headers };
    }
    const body = requestBody(request);
    if ("error" in body) {
      return { error: body.error };
    }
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
