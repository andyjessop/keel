import type { Database } from "../../database.ts";

/**
 * What the token operations depend on, supplied where a request begins. The
 * actor and the parsed input are arguments to each call.
 */
export interface TokensDeps {
  db: Database;
  /** Milliseconds since the epoch. */
  now: () => number;
  /** A new token secret: random, and in the shape the contract's `tokenSecret` describes. */
  newSecret: () => string;
}

function toBase64Url(bytes: Uint8Array): string {
  let text = "";
  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return btoa(text)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** The standard dependencies for a request. */
export function systemDeps(db: Database): TokensDeps {
  return {
    db,
    now: Date.now,
    // 32 random bytes is 43 base64url characters and 256 bits.
    newSecret: () =>
      `keel_pat_${toBase64Url(crypto.getRandomValues(new Uint8Array(32)))}`,
  };
}
