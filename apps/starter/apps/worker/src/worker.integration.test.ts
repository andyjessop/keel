import { problemSchema } from "@keel-starter/contracts/problem";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startTestWorker, type TestWorker } from "./testing/worker.ts";

let worker: TestWorker;
beforeAll(async () => {
  worker = await startTestWorker();
});
afterAll(() => worker.dispose());

describe("the real Worker in workerd", () => {
  it("answers an unknown API route with a problem over real HTTP", async () => {
    const response = await fetch(new URL("/api/nope", worker.origin));
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json",
    );
    const problem = problemSchema.parse(await response.json());
    expect(problem.code).toBe("route_not_found");
    expect(problem.requestId).toBe(response.headers.get("x-request-id"));
  });

  it("starts again on the state it left", async () => {
    await worker.stop();
    const again = await startTestWorker({ stateDir: worker.stateDir });
    try {
      const response = await fetch(new URL("/api/nope", again.origin));
      expect(response.status).toBe(404);
    } finally {
      await again.stop();
    }
  });
});
