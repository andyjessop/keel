const encoder = new TextEncoder();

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

function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) {
    return null;
  }
  try {
    const padded = text.replaceAll("-", "+").replaceAll("_", "/");
    const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

function hmacKey(secret: string, usage: "sign" | "verify"): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

const PURPOSE = "keel-notes csrf v1:";

/**
 * The CSRF token for one session: an HMAC of the session's secret token under
 * the Worker's CSRF secret. The browser can read it (the public session
 * returns it) but cannot forge one for another session, and it is useless
 * without that session's cookie.
 */
export async function csrfTokenFor(
  secret: string,
  sessionToken: string,
): Promise<string> {
  const signature = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(secret, "sign"),
    encoder.encode(PURPOSE + sessionToken),
  );
  return toBase64Url(new Uint8Array(signature));
}

/** Compares in constant time, through the platform's HMAC verify. */
export async function isValidCsrfToken(
  secret: string,
  sessionToken: string,
  presented: string | undefined,
): Promise<boolean> {
  const bytes = presented ? fromBase64Url(presented) : null;
  if (!bytes) {
    return false;
  }
  return crypto.subtle.verify(
    "HMAC",
    await hmacKey(secret, "verify"),
    bytes,
    encoder.encode(PURPOSE + sessionToken),
  );
}
