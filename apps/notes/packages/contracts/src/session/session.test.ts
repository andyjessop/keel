import { describe, expect, it } from "vitest";

import { session, signInInput, signUpInput } from "./public.ts";

describe("session shapes", () => {
  it("carries the person and the CSRF proof and nothing else", () => {
    expect(
      session.safeParse({ user: { id: "u1", name: "Ada" }, csrfToken: "c" })
        .success,
    ).toBe(true);
    expect(
      session.safeParse({
        user: { id: "u1", name: "Ada" },
        csrfToken: "c",
        token: "secret",
      }).success,
    ).toBe(false);
    expect(
      session.safeParse({
        user: { id: "u1", name: "Ada", email: "a@b.c" },
        csrfToken: "c",
      }).success,
    ).toBe(false);
  });

  it("asks for a plausible email and a password of a sensible length", () => {
    expect(
      signInInput.safeParse({ email: "a@b.co", password: "x" }).success,
    ).toBe(true);
    expect(
      signUpInput.safeParse({ name: "Ada", email: "a@b.co", password: "short" })
        .success,
    ).toBe(false);
    expect(
      signUpInput.safeParse({
        name: "Ada",
        email: "nope",
        password: "longenough",
      }).success,
    ).toBe(false);
  });
});
