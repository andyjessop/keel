import { createRoute } from "@hono/zod-openapi";
import { problemSchema } from "@keel-starter/contracts/problem";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { createApp } from "./app.ts";

describe("worker app", () => {
  it("answers an unknown API route with a 404 problem and a request id", async () => {
    const response = await createApp().request("/api/nope");
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    const problem = problemSchema.parse(await response.json());
    expect(problem.code).toBe("route_not_found");
    expect(problem.detail).toBe("No API route matches GET /api/nope.");
    expect(problem.requestId).toBe(response.headers.get("x-request-id"));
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
    const problem = problemSchema.parse(JSON.parse(text));
    expect(problem.code).toBe("internal_error");
    expect(problem.requestId).toBe(response.headers.get("x-request-id"));
  });

  it("answers a validated route's bad input with a 400 problem that names the field and not its value", async () => {
    const app = createApp();
    app.openapi(
      createRoute({
        method: "post",
        path: "/api/echo",
        request: {
          body: {
            required: true,
            content: {
              "application/json": { schema: z.strictObject({ n: z.number() }) },
            },
          },
        },
        responses: { 200: { description: "ok" } },
      }),
      (c) => c.body(null, 200),
    );
    const send = (body: string) =>
      app.request(
        "/api/echo",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            // A browser always sends its Origin with a POST. Apps that check it
            // (the session module does) refuse a POST without one.
            origin: "http://localhost",
          },
          body,
        },
        // No bindings: this route needs none. An app that reads them in a
        // guard (the session module does) needs the object to exist.
        {},
      );

    const wrongField = await send('{"n":"secret-value"}');
    expect(wrongField.status).toBe(400);
    const problem = problemSchema.parse(await wrongField.json());
    expect(problem.code).toBe("invalid_request");
    expect(problem.detail).toContain("n:");
    expect(problem.detail).not.toContain("secret-value");

    const notJson = await send("{not json");
    expect(notJson.status).toBe(400);
    expect(problemSchema.parse(await notJson.json()).code).toBe(
      "invalid_request",
    );
  });

  it("gives each request its own id", async () => {
    const app = createApp();
    const first = await app.request("/api/nope");
    const second = await app.request("/api/nope");
    expect(first.headers.get("x-request-id")).not.toBe(
      second.headers.get("x-request-id"),
    );
  });

  it("publishes its OpenAPI document", async () => {
    const response = await createApp().request("/api/openapi.json");
    expect(response.status).toBe(200);
    const document = (await response.json()) as { openapi: string };
    expect(document.openapi).toBe("3.1.0");
  });
});
