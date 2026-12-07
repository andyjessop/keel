import {
  DEVICE_CLIENT_ID,
  type DeviceAuthorisation,
  deviceAuthorisation,
  deviceToken,
} from "@keel-notes/contracts/device";
import { type Session, session } from "@keel-notes/contracts/session";

import { request, requestEmpty, type Server } from "./api.ts";
import { ApiError, CliError, UnreachableError } from "./errors.ts";
import type { SessionStore } from "./store.ts";

export const SIGN_IN_FIRST = "You are not signed in. Run keel-notes login.";
const REFUSED = "Sign-in was refused in the browser.";
const EXPIRED =
  "The code expired before it was approved. Run keel-notes login again.";
const SLOW_DOWN_SECONDS = 5;

export type Wait = (milliseconds: number) => Promise<void>;

/** Asks the server for a pair of codes: one to poll with, one for the person. */
export const startLogin = (server: Server): Promise<DeviceAuthorisation> =>
  request(
    server,
    {
      method: "POST",
      path: "/api/session/device/code",
      body: { clientId: DEVICE_CLIENT_ID },
    },
    deviceAuthorisation,
  );

type Poll = { token: string } | "pending" | "slow-down";

/** Asks once whether the person has answered. */
async function poll(server: Server, deviceCode: string): Promise<Poll> {
  try {
    return await request(
      server,
      {
        method: "POST",
        path: "/api/session/device/token",
        body: { clientId: DEVICE_CLIENT_ID, deviceCode },
      },
      deviceToken,
    );
  } catch (error) {
    const code = error instanceof ApiError ? error.code : null;
    if (code === "authorization_pending") {
      return "pending";
    }
    if (code === "slow_down") {
      return "slow-down";
    }
    if (code === "access_denied") {
      throw new CliError(REFUSED);
    }
    if (code === "expired_token") {
      throw new CliError(EXPIRED);
    }
    throw error;
  }
}

/** Polls until the person answers in the browser, as often as the server allows. */
async function waitForToken(
  server: Server,
  codes: DeviceAuthorisation,
  wait: Wait,
): Promise<string> {
  let interval = codes.interval;
  for (let waited = 0; waited < codes.expiresIn; waited += interval) {
    await wait(interval * 1000);
    const answer = await poll(server, codes.deviceCode);
    if (answer === "slow-down") {
      interval += SLOW_DOWN_SECONDS;
    } else if (answer !== "pending") {
      return answer.token;
    }
  }
  throw new CliError(EXPIRED);
}

const whoIs = (server: Server, token: string): Promise<Session> =>
  request(server, { path: "/api/session", token }, session);

/** Ends a session on the server. A session that has already ended is fine. */
async function endSession(server: Server, token: string): Promise<boolean> {
  try {
    const { csrfToken } = await whoIs(server, token);
    await requestEmpty(server, {
      method: "DELETE",
      path: "/api/session",
      token,
      headers: { "x-csrf-token": csrfToken },
    });
    return true;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return false;
    }
    throw error;
  }
}

/** Waits for approval, saves the new session and says whose it is. */
export async function finishLogin(
  server: Server,
  store: SessionStore,
  codes: DeviceAuthorisation,
  wait: Wait,
): Promise<string> {
  const token = await waitForToken(server, codes, wait);
  const previous = await store.read().catch(() => null);
  await store.write({ url: server.origin, token });
  if (previous?.url === server.origin) {
    // The sign-in this one replaces. If it can't be ended now, it expires.
    await endSession(server, previous.token).catch(() => false);
  }
  return (await whoIs(server, token)).user.name;
}

/** The token for this server, or a sentence saying why there is none. */
export async function tokenFor(
  server: Server,
  store: SessionStore,
): Promise<string> {
  const saved = await store.read();
  if (saved === null) {
    throw new CliError(SIGN_IN_FIRST);
  }
  // A token is only ever sent to the server that issued it.
  if (saved.url !== server.origin) {
    throw new CliError(
      `You are signed in to ${saved.url}, not ${server.origin}. Run keel-notes login --url ${server.origin}.`,
    );
  }
  return saved.token;
}

export async function whoami(
  server: Server,
  store: SessionStore,
): Promise<Session> {
  return whoIs(server, await tokenFor(server, store));
}

/**
 * Ends the session on the server, then forgets it here. If the server can't be
 * reached the token is kept, so that signing out can be tried again.
 */
export async function logout(
  server: Server,
  store: SessionStore,
): Promise<"signed-out" | "already-ended"> {
  const token = await tokenFor(server, store);
  let ended: boolean;
  try {
    ended = await endSession(server, token);
  } catch (error) {
    if (error instanceof UnreachableError) {
      throw new CliError(`${error.message} You are still signed in.`);
    }
    throw error;
  }
  await store.remove();
  return ended ? "signed-out" : "already-ended";
}
