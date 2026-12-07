import { tokenSecret } from "@keel-notes/contracts/tokens";

/**
 * The SHA-256 of a token's secret, in hex: what is stored and what a presented
 * token is looked up by. Returns undefined for something that cannot be one of
 * our secrets, so a malformed credential never reaches the database.
 */
export async function hashSecret(
  presented: string,
): Promise<string | undefined> {
  if (!tokenSecret.safeParse(presented).success) {
    return undefined;
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(presented),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
