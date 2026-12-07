import { z } from "zod";

/** Where the list resumes: just after this (updatedAt, id), newest first. */
export interface Position {
  updatedAt: number;
  id: string;
}

const payload = z.strictObject({
  /** Cursor format version, so the layout can change without silent misreads. */
  v: z.literal(1),
  /** What this cursor pages over. A cursor from another listing is refused. */
  scope: z.literal("active"),
  updatedAt: z.int().nonnegative(),
  id: z.string().min(1).max(128),
});

function encode(text: string): string {
  return btoa(text)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

function decode(text: string): string | null {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) {
    return null;
  }
  try {
    const padded = text.replaceAll("-", "+").replaceAll("_", "/");
    return atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
  } catch {
    return null;
  }
}

/**
 * An opaque continuation token. It carries no authority: the list query
 * always filters by the caller's own notebooks, so a forged cursor can only
 * choose where to start in the caller's own notes.
 */
export function encodeCursor(position: Position): string {
  return encode(JSON.stringify({ v: 1, scope: "active", ...position }));
}

/** The position a cursor names, or null when it is not one of ours. */
export function decodeCursor(cursor: string): Position | null {
  const text = decode(cursor);
  if (text === null) {
    return null;
  }
  try {
    const parsed = payload.safeParse(JSON.parse(text));
    return parsed.success
      ? { updatedAt: parsed.data.updatedAt, id: parsed.data.id }
      : null;
  } catch {
    return null;
  }
}
