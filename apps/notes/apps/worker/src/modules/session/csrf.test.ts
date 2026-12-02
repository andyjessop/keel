import { describe, expect, it } from "vitest";

import { csrfTokenFor, isValidCsrfToken } from "./csrf.ts";

describe("csrf tokens", () => {
  it("are stable for one session and differ between sessions", async () => {
    const a1 = await csrfTokenFor("secret-one", "session-a");
    expect(await csrfTokenFor("secret-one", "session-a")).toBe(a1);
    expect(await csrfTokenFor("secret-one", "session-b")).not.toBe(a1);
    expect(await csrfTokenFor("secret-two", "session-a")).not.toBe(a1);
  });

  it("are URL-safe and do not contain the session token", async () => {
    const token = await csrfTokenFor("secret-one", "session-a");
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(token).not.toContain("session-a");
  });

  it("accept only the token derived for that session", async () => {
    const token = await csrfTokenFor("secret-one", "session-a");
    expect(await isValidCsrfToken("secret-one", "session-a", token)).toBe(true);
    expect(await isValidCsrfToken("secret-one", "session-b", token)).toBe(
      false,
    );
    expect(await isValidCsrfToken("secret-two", "session-a", token)).toBe(
      false,
    );
  });

  it("reject missing, malformed and altered tokens", async () => {
    const token = await csrfTokenFor("secret-one", "session-a");
    const altered = `${token.slice(0, -2)}${token.endsWith("AA") ? "BB" : "AA"}`;
    for (const presented of [undefined, "", "not base64!", "AA", altered]) {
      expect(await isValidCsrfToken("secret-one", "session-a", presented)).toBe(
        false,
      );
    }
  });
});
