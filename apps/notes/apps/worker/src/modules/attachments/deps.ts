import type { Database } from "../../database.ts";
import type { Bindings } from "../../env.ts";

export type { Database };

/** One hour: long enough to choose a file and send it, short enough that abandoned reservations don't pile up. */
export const RESERVATION_TTL_MS_DEFAULT = 60 * 60 * 1000;

/**
 * Failure switches, asked by the finalise operation. Each answers true once
 * for each attachment when its variable is `1`, and false afterwards, so a
 * retry gets through. They exist so a person or a test can interrupt a real
 * upload (see `Bindings`); nothing deployed has the variables.
 */
export interface Faults {
  /** Stop after the stored bytes were checked and before D1 is written. */
  failBeforeFinalise: (attachmentId: string) => boolean;
  /** Commit, then fail before the caller hears of it. */
  loseFinaliseReply: (attachmentId: string) => boolean;
}

/**
 * What the attachment operations depend on, supplied where a request begins.
 * The actor and the parsed input are arguments to each call, not dependencies.
 */
export interface AttachmentsDeps {
  db: Database;
  /** Where the bytes are. The module owns every read and write of it. */
  bucket: R2Bucket;
  /** Milliseconds since the epoch. */
  now: () => number;
  /** A new opaque attachment id. It names the stored object. */
  newAttachmentId: () => string;
  /** A new event id, one per write attempt. */
  newEventId: () => string;
  /** How long a reservation lasts. */
  reservationTtlMs: number;
  faults: Faults;
}

const fired = new Set<string>();

function once(flag: string | undefined, kind: string, id: string): boolean {
  if (flag !== "1") {
    return false;
  }
  const key = `${kind}:${id}`;
  if (fired.has(key)) {
    return false;
  }
  fired.add(key);
  return true;
}

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let text = "";
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return btoa(text)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function ttl(raw: string | undefined): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0
    ? value
    : RESERVATION_TTL_MS_DEFAULT;
}

/** The standard dependencies for a request, from the Worker's bindings. */
export function systemDeps(
  db: Database,
  env: Pick<
    Bindings,
    | "ATTACHMENTS"
    | "ATTACHMENT_RESERVATION_TTL_MS"
    | "FAULT_ATTACHMENT_FAIL_BEFORE_FINALISE"
    | "FAULT_ATTACHMENT_LOSE_FINALISE_REPLY"
  >,
): AttachmentsDeps {
  return {
    db,
    bucket: env.ATTACHMENTS,
    now: Date.now,
    newAttachmentId: randomId,
    newEventId: () => crypto.randomUUID(),
    reservationTtlMs: ttl(env.ATTACHMENT_RESERVATION_TTL_MS),
    faults: {
      failBeforeFinalise: (id: string): boolean =>
        once(env.FAULT_ATTACHMENT_FAIL_BEFORE_FINALISE, "before", id),
      loseFinaliseReply: (id: string): boolean =>
        once(env.FAULT_ATTACHMENT_LOSE_FINALISE_REPLY, "reply", id),
    },
  };
}
