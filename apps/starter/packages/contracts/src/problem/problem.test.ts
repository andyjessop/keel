import { describe, expect, it } from "vitest";

import { PROBLEM_CONTENT_TYPE, problemSchema } from "./public.ts";

describe("problemSchema", () => {
  it("defaults the type to about:blank and keeps extension members", () => {
    const parsed = problemSchema.parse({
      title: "Not Found",
      status: 404,
      code: "route_not_found",
      requestId: "r1",
    });
    expect(parsed.type).toBe("about:blank");
    expect(parsed.requestId).toBe("r1");
  });

  it("requires a public code and an error status", () => {
    expect(problemSchema.safeParse({ title: "x", status: 404 }).success).toBe(
      false,
    );
    expect(
      problemSchema.safeParse({ title: "x", status: 200, code: "c" }).success,
    ).toBe(false);
  });

  it("names the media type", () => {
    expect(PROBLEM_CONTENT_TYPE).toBe("application/problem+json");
  });
});
