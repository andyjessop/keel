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
