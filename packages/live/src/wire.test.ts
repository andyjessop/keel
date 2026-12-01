import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  encodeLiveError,
  encodeLiveMore,
  encodeLiveSnapshot,
  LIVE_MAX_CLIENT_FRAME_BYTES,
  LIVE_MAX_SERVER_FRAME_BYTES,
  liveClientFrame,
  liveServerFrame,
  parseLiveClientFrame,
  parseLiveFrame,
  parseLiveServerFrame,
  parseLiveWireFrame,
  readLiveFrameText,
} from "./wire.ts";

const refresh = { type: "more", cursor: "*" };
const snapshot = { type: "snapshot", revision: 0, data: { title: "Minutes" } };
const error = { type: "error", code: "forbidden", detail: "Access denied." };
const json = (value: unknown): string => JSON.stringify(value);

describe("live wire direction", () => {
  it("accepts a refresh from a client and snapshots and errors from a server", () => {
    expect(parseLiveClientFrame(json(refresh))).toEqual(refresh);
    for (const frame of [
      snapshot,
      error,
      { ...snapshot, revision: 12, data: null },
      { type: "error", code: "gone" },
    ]) {
      expect(parseLiveServerFrame(json(frame))).toEqual(frame);
    }
  });

  it("rejects a frame sent the wrong way", () => {
    expect(parseLiveClientFrame(json(snapshot))).toBeUndefined();
    expect(parseLiveClientFrame(json(error))).toBeUndefined();
    expect(parseLiveServerFrame(json(refresh))).toBeUndefined();
    expect(parseLiveClientFrame('{"type":"more","cursor":"next"}')).toBe(
      undefined,
    );
  });

  it("rejects anything that isn't exactly a declared frame", () => {
    const bad = [
      "",
      "{",
      "null",
      "[]",
      "42",
      '{"type":"snapshot","revision":2}',
      '{"type":"x"}',
      '{"type":"error"}',
      ...[
        { ...snapshot, revision: -1 },
        { ...snapshot, revision: 2.5 },
        { ...snapshot, revision: Number.MAX_SAFE_INTEGER + 1 },
        { ...snapshot, revision: "3" },
        { ...snapshot, privateOwner: "a" },
        { ...error, detail: 4 },
        { ...error, code: "" },
        { ...error, extra: true },
      ].map(json),
    ];
    for (const text of bad) {
      expect(parseLiveServerFrame(text)).toBeUndefined();
    }
    expect(
      parseLiveClientFrame(json({ ...refresh, private: 1 })),
    ).toBeUndefined();
  });

  it("applies the feature schema to the data a snapshot carries", () => {
    const note = z.strictObject({ title: z.string().min(1) });
    const valid = parseLiveServerFrame(json(snapshot));
    expect(
      valid?.type === "snapshot" && note.safeParse(valid.data).success,
    ).toBe(true);
    const wrongResource = parseLiveServerFrame(
      '{"type":"snapshot","revision":4,"data":42}',
    );
    expect(wrongResource?.type).toBe("snapshot");
    expect(
      wrongResource?.type === "snapshot" &&
        note.safeParse(wrongResource.data).success,
    ).toBe(false);
  });

  it("round-trips the encoders", () => {
    expect(parseLiveClientFrame(encodeLiveMore())).toEqual(refresh);
    expect(parseLiveServerFrame(encodeLiveError("GONE", "It went."))).toEqual({
      type: "error",
      code: "GONE",
      detail: "It went.",
    });
    expect(parseLiveServerFrame(encodeLiveError("GONE"))).toEqual({
      type: "error",
      code: "GONE",
    });
    expect(() => encodeLiveError("")).toThrow();
  });

  it("exposes the schemas so a feature can build on them", () => {
    expect(liveClientFrame.safeParse(refresh).success).toBe(true);
    expect(liveServerFrame.safeParse(snapshot).success).toBe(true);
    expect(liveServerFrame.safeParse(refresh).success).toBe(false);
  });
});

describe("live wire size limit", () => {
  it("rejects oversized text before parsing it", () => {
    const limit = LIVE_MAX_CLIENT_FRAME_BYTES;
    const padded = (size: number): string =>
      json({ type: "more", cursor: "*" }).padEnd(size, " ");
    expect(parseLiveClientFrame(padded(limit))).toEqual(refresh);
    expect(parseLiveClientFrame(padded(limit + 1))).toBeUndefined();

    // JSON.parse must never see an oversized frame, valid or not.
    const parse = JSON.parse;
    let parsed = 0;
    JSON.parse = (...args: Parameters<typeof JSON.parse>) => {
      parsed += 1;
      return parse(...args);
    };
    try {
      expect(parseLiveClientFrame(padded(limit + 1))).toBeUndefined();
    } finally {
      JSON.parse = parse;
    }
    expect(parsed).toBe(0);
  });

  it("counts bytes, not characters", () => {
    // Each of these is one UTF-16 unit but several UTF-8 bytes.
    expect(readLiveFrameText("é".repeat(5), 9)).toBeUndefined();
    expect(readLiveFrameText("é".repeat(5), 10)).toBe("é".repeat(5));
    expect(readLiveFrameText("€".repeat(3), 8)).toBeUndefined();
    expect(readLiveFrameText("€".repeat(3), 9)).toBe("€".repeat(3));
    expect(readLiveFrameText("😀", 3)).toBeUndefined();
    expect(readLiveFrameText("😀", 4)).toBe("😀");
  });

  it("reads bytes from a socket that delivers them, and rejects invalid UTF-8", () => {
    const bytes = new TextEncoder().encode(json(refresh));
    expect(parseLiveClientFrame(bytes)).toEqual(refresh);
    expect(parseLiveClientFrame(bytes.buffer as ArrayBuffer)).toEqual(refresh);
    expect(parseLiveClientFrame(Buffer.from(json(refresh)))).toEqual(refresh);
    expect(parseLiveClientFrame(new Uint8Array([0xff, 0xfe]))).toBeUndefined();
    expect(
      parseLiveClientFrame(new Uint8Array(LIVE_MAX_CLIENT_FRAME_BYTES + 1)),
    ).toBeUndefined();
    expect(parseLiveClientFrame(new Blob(["x"]))).toBeUndefined();
    expect(parseLiveClientFrame(undefined)).toBeUndefined();
  });

  it("accepts a larger server frame by default and honours a custom limit", () => {
    const big = json({
      type: "snapshot",
      revision: 1,
      data: "x".repeat(LIVE_MAX_CLIENT_FRAME_BYTES * 2),
    });
    expect(parseLiveServerFrame(big)?.type).toBe("snapshot");
    expect(parseLiveServerFrame(big, 100)).toBeUndefined();
    expect(LIVE_MAX_SERVER_FRAME_BYTES).toBeGreaterThan(
      LIVE_MAX_CLIENT_FRAME_BYTES,
    );
    expect(parseLiveFrame(z.string(), '"ok"', 4)).toBe("ok");
    expect(parseLiveFrame(z.string(), '"ok"', 3)).toBeUndefined();
  });
});

describe("the deprecated helpers kept for the notes dev server", () => {
  it("still read and write frames, and still check their shape", () => {
    expect(parseLiveWireFrame(encodeLiveMore())).toEqual(refresh);
    expect(parseLiveWireFrame(encodeLiveSnapshot(3, [1, 2]))).toEqual({
      type: "snapshot",
      revision: 3,
      data: [1, 2],
    });
    expect(parseLiveWireFrame("nope")).toBeUndefined();
    expect(() => encodeLiveSnapshot(-1, null)).toThrow();
  });
});

describe("the skill's reference copy of the protocol", () => {
  it("accepts and rejects the same frames as the package", async () => {
    const skill = await import(
      "../../../.agents/skills/keel-live/protocol/wire.ts"
    );
    const frames = [
      refresh,
      snapshot,
      error,
      { ...snapshot, revision: -1 },
      { ...snapshot, revision: 2.5 },
      { ...snapshot, privateOwner: "a" },
      { ...error, code: "" },
      { type: "more", cursor: "next" },
    ].map(json);
    for (const text of [...frames, "", "{", "[]"]) {
      expect(skill.parseFrame(skill.clientFrame, text)).toEqual(
        parseLiveClientFrame(text),
      );
      expect(skill.parseFrame(skill.serverFrame, text)).toEqual(
        parseLiveServerFrame(text),
      );
    }
  });
});
