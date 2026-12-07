/**
 * Request failures and the gate that decides which error text users may see.
 */

/**
 * A failed request, as stored in RTK Query state and thrown by `unwrap()`.
 * It is a plain object so it stays serialisable in the store.
 * `status` is the HTTP status, or 0 when no response arrived.
 * `detail` is the server's own sentence, or empty when there is none.
 */
export interface RequestError {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  readonly requestId: string | null;
}

export function requestError(
  status: number,
  code: string,
  detail = "",
  requestId: string | null = null,
): RequestError {
  return { status, code, detail, requestId };
}

export function isRequestError(value: unknown): value is RequestError {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.status === "number" &&
    typeof record.code === "string" &&
    typeof record.detail === "string" &&
    (record.requestId === null || typeof record.requestId === "string")
  );
}

/** The server gave up (any 5xx) or timed out (408), possibly after doing the work. */
const isServerFailure = (status: number): boolean =>
  status === 408 || status >= 500;
/** Codes for a success response that arrived but could not be read. */
const UNREADABLE_SUCCESS = new Set(["INVALID_RESPONSE", "EMPTY_RESPONSE"]);

/**
 * True when a failed mutation may still have been carried out: no reply
 * arrived, the server failed (any 5xx, or a timeout), or it answered with a
 * success the client could not read. The caller can't tell "not done" from
 * "done", so the right move is to keep the user's draft and replay the same
 * command (same `commandId`), never to start a new one.
 *
 * A refusal the app sent with a 4xx is definite, so it is not uncertain. A
 * 5xx is not: the server may have committed before it failed, and replaying
 * the same command is safe either way.
 */
export function isOutcomeUncertain(error: unknown): boolean {
  if (!isRequestError(error)) {
    return false;
  }
  if (error.status === 0) {
    return error.code === "NETWORK";
  }
  if (error.status >= 200 && error.status < 300) {
    return UNREADABLE_SUCCESS.has(error.code);
  }
  return isServerFailure(error.status);
}

const INTERNAL_ALL_CAPS = /^[A-Z][A-Z0-9_]*(?::\d+)?$/;
const INTERNAL_TOKENS = new Set(["unauthenticated", "Request failed."]);

/** True when `detail` is an implementation label rather than a sentence for people. */
export function looksLikeInternalErrorDetail(detail: string): boolean {
  const trimmed = detail.trim();
  return (
    trimmed.length === 0 ||
    trimmed.startsWith("LIVE_") ||
    INTERNAL_ALL_CAPS.test(trimmed) ||
    INTERNAL_TOKENS.has(trimmed)
  );
}

/** Returns `raw` when it reads as copy for people, and `fallback` otherwise. */
export function userFacingDetail(
  raw: string | null | undefined,
  fallback: string,
): string {
  if (raw === null || raw === undefined) {
    return fallback;
  }
  const trimmed = raw.trim();
  return looksLikeInternalErrorDetail(trimmed) ? fallback : trimmed;
}

/**
 * Turns any failure into what slice state may hold: a message a person can
 * read, and the server's request id when there is one. `fallback` names the
 * journey, such as "The skill could not be archived."
 */
export function appFailure(
  error: unknown,
  fallback: string,
): { detail: string; requestId: string | null } {
  if (isRequestError(error)) {
    return {
      detail: userFacingDetail(error.detail, fallback),
      requestId: error.requestId,
    };
  }
  return { detail: fallback, requestId: null };
}
