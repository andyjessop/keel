import { describe, expect, it } from "vitest";

import { decodeCursor, encodeCursor } from "./cursor.ts";

describe("cursor", () => {
  it("round-trips a position and is URL-safe", () => {
    const cursor = encodeCursor({ updatedAt: 1_764_000_000_000, id: "ab_-Z" });
    expect(cursor).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCursor(cursor)).toEqual({
      updatedAt: 1_764_000_000_000,
      id: "ab_-Z",
    });
  });

  it("refuses anything that is not a cursor of this version and scope", () => {
    const b64 = (value: unknown) =>
      btoa(JSON.stringify(value)).replaceAll("=", "");
    for (const bad of [
      "",
      "!!!",
      "bm90LWpzb24",
      b64({ v: 2, scope: "active", updatedAt: 1, id: "a" }),
      b64({ v: 1, scope: "archived", updatedAt: 1, id: "a" }),
      b64({ v: 1, scope: "active", updatedAt: -1, id: "a" }),
      b64({ v: 1, scope: "active", updatedAt: 1, id: "a", extra: true }),
    ]) {
      expect(decodeCursor(bad)).toBeNull();
    }
  });
});
