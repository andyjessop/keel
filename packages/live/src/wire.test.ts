import { describe, expect, it } from "vitest";

import {
  encodeLiveError,
  encodeLiveMore,
  encodeLiveSnapshot,
  parseLiveWireFrame,
} from "./wire.ts";

describe("live wire frames", () => {
  it("round-trips each frame", () => {
    expect(parseLiveWireFrame(encodeLiveSnapshot(3, [1, 2]))).toEqual({
      type: "snapshot",
      revision: 3,
      data: [1, 2],
    });
    expect(parseLiveWireFrame(encodeLiveError("GONE", "It went."))).toEqual({
      type: "error",
      code: "GONE",
      detail: "It went.",
    });
    expect(parseLiveWireFrame(encodeLiveMore())).toEqual({
      type: "more",
      cursor: "*",
    });
  });

  it("rejects anything that isn't a frame", () => {
    for (const text of [
      "",
      "nope",
      "[]",
      '{"type":"snapshot","revision":1.5}',
      '{"type":"error"}',
      '{"type":"x"}',
    ]) {
      expect(parseLiveWireFrame(text)).toBeUndefined();
    }
  });
});
