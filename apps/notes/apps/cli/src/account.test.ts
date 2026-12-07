import { describe, expect, it } from "vitest";

import {
  finishLogin,
  logout,
  startLogin,
  tokenFor,
  whoami,
} from "./account.ts";
import {
  ada,
  empty,
  fakeServer,
  json,
  ORIGIN,
  problem,
  temporaryStore,
} from "./testing.ts";

const codes = {
  deviceCode: "device-1",
  userCode: "WDJBMJHT",
  verificationUri: `${ORIGIN}/device`,
  verificationUriComplete: `${ORIGIN}/device?user_code=WDJBMJHT`,
  expiresIn: 600,
  interval: 5,
};
const TOKEN_PATH = "POST /api/session/device/token";
const pending = () => problem(400, "authorization_pending", "Not yet.");

/** A wait that returns at once and records how long was asked for. */
function clock() {
  const waits: number[] = [];
  return {
    waits,
    wait: (ms: number) => {
      waits.push(ms);
      return Promise.resolve();
    },
  };
}

describe("login", () => {
  it("asks for codes as the Notes command line", async () => {
    const { server, sent } = fakeServer({
      "POST /api/session/device/code": [json(codes)],
    });

    await expect(startLogin(server)).resolves.toEqual(codes);
    expect(sent[0]?.body).toEqual({ clientId: "keel-notes-cli" });
    expect(sent[0]?.headers.get("origin")).toBe(ORIGIN);
  });

  it("polls until approved, slower when told to, and saves the token", async () => {
    const { server } = fakeServer({
      [TOKEN_PATH]: [
        pending(),
        problem(400, "slow_down", "Too often."),
        pending(),
        json({ token: "token-1" }),
      ],
      "GET /api/session": [ada()],
    });
    const store = await temporaryStore();
    const { waits, wait } = clock();

    await expect(finishLogin(server, store, codes, wait)).resolves.toBe("Ada");

    expect(waits).toEqual([5000, 5000, 10_000, 10_000]);
    await expect(store.read()).resolves.toEqual({
      url: ORIGIN,
      token: "token-1",
    });
  });

  it.each([
    ["access_denied", "Sign-in was refused in the browser."],
    ["expired_token", "The code expired before it was approved."],
    ["invalid_grant", "No such code."],
  ])("stops on %s and saves nothing", async (code, message) => {
    const { server } = fakeServer({
      [TOKEN_PATH]: [problem(400, code, "No such code.")],
    });
    const store = await temporaryStore();

    await expect(
      finishLogin(server, store, codes, clock().wait),
    ).rejects.toThrow(message);
    await expect(store.read()).resolves.toBeNull();
  });

  it("gives up when the codes run out", async () => {
    const { server } = fakeServer({ [TOKEN_PATH]: [pending(), pending()] });

    await expect(
      finishLogin(
        server,
        await temporaryStore(),
        { ...codes, expiresIn: 10 },
        clock().wait,
      ),
    ).rejects.toThrow("The code expired");
  });

  it("ends the sign-in it replaces", async () => {
    const { server, sent } = fakeServer({
      [TOKEN_PATH]: [json({ token: "token-2" })],
      "GET /api/session": [ada(), ada()],
      "DELETE /api/session": [empty()],
    });
    const store = await temporaryStore("token-1");

    await finishLogin(server, store, codes, clock().wait);

    const ended = sent.find((request) => request.method === "DELETE");
    expect(ended?.headers.get("authorization")).toBe("Bearer token-1");
    await expect(store.read()).resolves.toMatchObject({ token: "token-2" });
  });
});

describe("a saved sign-in", () => {
  it("says to sign in when there is none", async () => {
    const { server, sent } = fakeServer({});

    await expect(tokenFor(server, await temporaryStore())).rejects.toThrow(
      "You are not signed in.",
    );
    expect(sent).toEqual([]);
  });

  it("is never sent to another server", async () => {
    const { server, sent } = fakeServer({});
    const elsewhere = { ...server, origin: "https://notes.example.com" };

    await expect(
      whoami(elsewhere, await temporaryStore("token-1")),
    ).rejects.toThrow(`You are signed in to ${ORIGIN}`);
    expect(sent).toEqual([]);
  });

  it("says whose it is", async () => {
    const { server, sent } = fakeServer({ "GET /api/session": [ada()] });

    const answer = await whoami(server, await temporaryStore("token-1"));

    expect(answer.user.name).toBe("Ada");
    expect(sent[0]?.headers.get("authorization")).toBe("Bearer token-1");
  });

  it("reports an answer that doesn't match the contract", async () => {
    const { server } = fakeServer({
      "GET /api/session": [json({ user: "Ada" })],
    });

    await expect(
      whoami(server, await temporaryStore("token-1")),
    ).rejects.toThrow("does not understand");
  });
});

describe("logout", () => {
  it("ends the session on the server, then forgets it", async () => {
    const { server, sent } = fakeServer({
      "GET /api/session": [ada()],
      "DELETE /api/session": [empty()],
    });
    const store = await temporaryStore("token-1");

    await expect(logout(server, store)).resolves.toBe("signed-out");

    expect(sent[1]?.headers.get("x-csrf-token")).toBe("csrf-1");
    expect(sent[1]?.headers.get("origin")).toBe(ORIGIN);
    await expect(store.read()).resolves.toBeNull();
  });

  it("forgets a session the server has already ended", async () => {
    const { server } = fakeServer({
      "GET /api/session": [problem(401, "unauthorized", "Sign in.")],
    });
    const store = await temporaryStore("token-1");

    await expect(logout(server, store)).resolves.toBe("already-ended");
    await expect(store.read()).resolves.toBeNull();
  });

  it("keeps the token when the server can't be reached", async () => {
    const { server } = fakeServer({ "GET /api/session": ["unreachable"] });
    const store = await temporaryStore("token-1");

    await expect(logout(server, store)).rejects.toThrow(
      "You are still signed in.",
    );
    await expect(store.read()).resolves.toMatchObject({ token: "token-1" });
  });
});
