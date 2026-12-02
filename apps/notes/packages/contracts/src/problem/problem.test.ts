import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  failure,
  PROBLEM_CONTENT_TYPE,
  problemOf,
  problemSchema,
  success,
} from "./public.ts";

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

  it("requires a public code, an error status and a request id", () => {
    expect(problemSchema.safeParse({ title: "x", status: 404 }).success).toBe(
      false,
    );
    expect(
      problemSchema.safeParse({
        title: "x",
        status: 200,
        code: "c",
        requestId: "r",
      }).success,
    ).toBe(false);
    expect(
      problemSchema.safeParse({ title: "x", status: 404, code: "c" }).success,
    ).toBe(false);
  });

  it("names the media type", () => {
    expect(PROBLEM_CONTENT_TYPE).toBe("application/problem+json");
  });
});

describe("response helpers", () => {
  it("problemOf narrows the status and the codes", () => {
    const conflict = problemOf(409, z.enum(["a", "b"]));
    const base = { title: "t", requestId: "r" };
    expect(
      conflict.safeParse({ ...base, status: 409, code: "a" }).success,
    ).toBe(true);
    expect(
      conflict.safeParse({ ...base, status: 404, code: "a" }).success,
    ).toBe(false);
    expect(
      conflict.safeParse({ ...base, status: 409, code: "c" }).success,
    ).toBe(false);
  });

  it("documents failures as problem+json and successes as json", () => {
    expect(Object.keys(failure("x", z.string()).content)).toEqual([
      PROBLEM_CONTENT_TYPE,
    ]);
    expect(Object.keys(success("x", z.string()).content)).toEqual([
      "application/json",
    ]);
  });
});
