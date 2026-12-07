import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  encodeLiveError,
  encodeLiveSnapshotFrame,
  LIVE_CLOSE,
  LIVE_MAX_SERVER_FRAME_BYTES,
  parseLiveClientFrame,
} from "./server.ts";
import { parseLiveServerFrame } from "./wire.ts";

const noteSchema = z.strictObject({ id: z.string(), title: z.string().min(1) });
const listSchema = z.strictObject({ items: z.array(noteSchema) });

describe("encodeLiveSnapshotFrame", () => {
  it("sends a snapshot the client parses, carrying the validated data", () => {
    const text = encodeLiveSnapshotFrame(listSchema, 7, {
      items: [{ id: "a", title: "Minutes" }],
    });
    expect(parseLiveServerFrame(text)).toEqual({
      type: "snapshot",
      revision: 7,
      data: { items: [{ id: "a", title: "Minutes" }] },
    });
  });

  it("refuses data that doesn't match the feature schema", () => {
    expect(() =>
      encodeLiveSnapshotFrame(listSchema, 1, {
        items: [{ id: "a", title: "" }],
      }),
    ).toThrow(z.ZodError);
    expect(() =>
      encodeLiveSnapshotFrame(listSchema, 1, {
        items: [{ id: "a", title: "x", ownerEmail: "a@b.c" }],
      } as never),
    ).toThrow(z.ZodError);
  });

  it("types the data from the schema", () => {
    expect(() =>
      // @ts-expect-error `title` must be a string
      encodeLiveSnapshotFrame(noteSchema, 1, { id: "a", title: 3 }),
    ).toThrow(z.ZodError);
    expect(
      encodeLiveSnapshotFrame(noteSchema, 1, { id: "a", title: "t" }),
    ).toContain('"revision":1');
  });

  it("does not send fields a non-strict schema would strip", () => {
    const loose = z.object({ id: z.string() });
    const text = encodeLiveSnapshotFrame(loose, 1, {
      id: "a",
      secret: "x",
    } as { id: string });
    expect(parseLiveServerFrame(text)).toMatchObject({ data: { id: "a" } });
    expect(text).not.toContain("secret");
  });

  it("refuses a bad revision or a frame the client would reject for size", () => {
    for (const revision of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() =>
        encodeLiveSnapshotFrame(z.string(), revision, "x"),
      ).toThrow();
    }
    expect(() =>
      encodeLiveSnapshotFrame(
        z.string(),
        1,
        "x".repeat(LIVE_MAX_SERVER_FRAME_BYTES),
      ),
    ).toThrow(/LIVE_SNAPSHOT_TOO_LARGE/);
  });
});

describe("the server helper", () => {
  it("reads only a refresh from a client", () => {
    expect(parseLiveClientFrame('{"type":"more","cursor":"*"}')).toEqual({
      type: "more",
      cursor: "*",
    });
    expect(parseLiveClientFrame(encodeLiveError("x"))).toBeUndefined();
    expect(
      parseLiveClientFrame(
        encodeLiveSnapshotFrame(noteSchema, 1, { id: "a", title: "t" }),
      ),
    ).toBeUndefined();
  });

  it("keeps the close codes", () => {
    expect(LIVE_CLOSE).toEqual({
      unauthenticated: 4001,
      forbidden: 4003,
      gone: 4004,
    });
  });

  it("imports nothing that needs a browser or Node", () => {
    for (const file of ["wire.ts", "server.ts"]) {
      const source = readFileSync(
        new URL(`./${file}`, import.meta.url),
        "utf8",
      );
      const specifiers = [...source.matchAll(/from "([^"]+)"/g)].map(
        (match) => match[1],
      );
      for (const specifier of specifiers) {
        expect(["zod", "./wire.ts"]).toContain(specifier);
      }
      expect(source).not.toMatch(/\b(window|document|process|Buffer)\b\./);
    }
  });
});
