import { problemSchema } from "@keel-starter/contracts/problem";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createApp } from "./app.ts";
import { TestBrowser } from "./testing/browser.ts";
import { createTestDatabase, type TestDatabase } from "./testing/database.ts";

let database: TestDatabase;
beforeAll(async () => {
  database = await createTestDatabase();
});
afterAll(() => database.dispose());

describe("the app over a real local D1", () => {
  it("has the database binding the migrations were applied to", async () => {
    const row = await database.env.DB.prepare("SELECT 1 AS one").first<{
      one: number;
    }>();
    expect(row?.one).toBe(1);
  });

  it("answers an unknown route with a problem that carries the request id", async () => {
    const browser = new TestBrowser(createApp(), database.env);
    const reply = await browser.get("/api/nope");
    expect(reply.status).toBe(404);
    expect(reply.code).toBe("route_not_found");
    expect(reply.headers.get("content-type")).toBe("application/problem+json");
    expect(problemSchema.parse(reply.body).requestId).toBe(
      reply.headers.get("x-request-id"),
    );
  });
});
