/** Sorts object keys recursively so equal inputs always serialise equally. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, member]) => member !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, member]) => [key, canonical(member)]),
    );
  }
  return value;
}

/**
 * A SHA-256 of the operation and its validated input, without the command
 * id (the id is the key, not part of what the key vouches for). The same
 * intent always hashes the same; changing any other field of the input, such
 * as the target or an expected revision, changes it.
 */
export async function inputHash(
  operation: string,
  input: Record<string, unknown>,
): Promise<string> {
  const { commandId: _commandId, ...rest } = input;
  const bytes = new TextEncoder().encode(
    JSON.stringify(canonical({ operation, ...rest })),
  );
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}
