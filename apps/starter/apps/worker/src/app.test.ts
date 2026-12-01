import { problemSchema } from "@keel-starter/contracts/problem";
import { describe, expect, it } from "vitest";

import { createApp } from "./app.ts";

describe("worker app", () => {
  it("answers an unknown API route with a 404 problem", async () => {
    const response = await createApp().request("/api/nope");
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json",
    );
    const problem = problemSchema.parse(await response.json());
    expect(problem.code).toBe("route_not_found");
    expect(problem.detail).toBe("No API route matches GET /api/nope.");
  });

  it("answers a failing handler with a 500 problem that hides the cause", async () => {
    const app = createApp();
    app.get("/api/boom", () => {
      throw new Error("secret database detail");
    });
    const response = await app.request("/api/boom");
    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json",
    );
    const text = await response.text();
    expect(text).not.toContain("secret");
    expect(problemSchema.parse(JSON.parse(text)).code).toBe("internal_error");
  });
});
