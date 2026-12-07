/**
 * The Notes command line against the real Worker: its own process, its own
 * sign-in file, HTTP over the loopback. The only part played by the test is the
 * person, who approves the code with the requests the browser page sends.
 */
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { session } from "@keel-notes/contracts/session";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { startTestWorker, type TestWorker } from "./testing/worker.ts";

const run = promisify(execFile);
const path = (relative: string) =>
  fileURLToPath(new URL(relative, import.meta.url).href);
const CLI = path("../../cli/bin/run.js");
const SEED = path("../scripts/seed.mjs");

let worker: TestWorker;
let config: string;
let env: NodeJS.ProcessEnv;

beforeAll(async () => {
  worker = await startTestWorker();
  config = mkdtempSync(join(tmpdir(), "keel-notes-cli-"));
  // The command line as a person runs it, not as part of a test run.
  const { NODE_ENV: _, KEEL_NOTES_URL: __, ...inherited } = process.env;
  env = { ...inherited, KEEL_NOTES_CLI_CONFIG_DIR: config };
  // Ada, with the notes "Apples" and "Shopping".
  await run(process.execPath, [SEED, worker.origin]);
});

afterAll(async () => {
  await worker?.dispose();
  rmSync(config, { recursive: true, force: true });
});

const cli = (...args: string[]) =>
  run(process.execPath, [CLI, ...args], { env });

/** What the browser does once Ada has signed in and pressed Approve. */
async function approveAsAda(userCode: string): Promise<void> {
  const send = (url: string, body: object, headers: object = {}) =>
    fetch(new URL(url, worker.origin), {
      method: "POST",
      headers: {
        origin: worker.origin,
        "content-type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
    });
  const signedIn = await send("/api/session", {
    email: "ada@example.com",
    password: "keel-demo-1",
  });
  const { csrfToken } = session.parse(await signedIn.json());
  const headers = {
    cookie: signedIn.headers.getSetCookie()[0]?.split(";")[0],
    "x-csrf-token": csrfToken,
  };
  const checked = await send(
    "/api/session/device/check",
    { userCode },
    headers,
  );
  expect(checked.status).toBe(200);
  const approved = await send(
    "/api/session/device/approve",
    { userCode },
    headers,
  );
  expect(approved.status).toBe(204);
}

/** Runs `login`, hands the printed code to `answer`, and waits for it to end. */
async function login(
  answer: (userCode: string) => Promise<void>,
): Promise<{ code: number | null; output: string }> {
  const child = spawn(
    process.execPath,
    [CLI, "login", "--url", worker.origin],
    { env },
  );
  let output = "";
  let answered: Promise<void> | undefined;
  const read = (chunk: Buffer): void => {
    output += chunk.toString();
    const link = output.match(/\/device\?user_code=([A-Z0-9-]+)\s/);
    if (link?.[1]) {
      answered ??= answer(link[1]);
    }
  };
  child.stdout.on("data", read);
  child.stderr.on("data", read);
  const code = await new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", resolve);
  });
  await answered;
  return { code, output };
}

describe("the Notes command line", () => {
  it("signs in with a code, reads and writes notes, and signs out", async () => {
    const signedIn = await login(approveAsAda);
    expect(signedIn.output).toContain(
      `Open ${worker.origin}/device?user_code=`,
    );
    expect(signedIn.output).toContain("Signed in as Ada");
    expect(signedIn.code).toBe(0);

    const file = join(config, "session.json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    expect(saved.url).toBe(worker.origin);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(signedIn.output).not.toContain(saved.token);

    // No --url from here on: it is remembered with the sign-in.
    const listed = await cli("notes", "list");
    expect(listed.stdout).toContain("Apples");
    expect(listed.stdout).toContain("Shopping");

    const created = await cli("notes", "create", "Pears", "--body", "Two.");
    expect(created.stdout).toMatch(/^Created note \S+\./);
    expect((await cli("notes", "list")).stdout).toContain("Pears");
    expect((await cli("whoami")).stdout).toContain("as Ada.");

    expect((await cli("logout")).stdout).toContain("Signed out.");
    await expect(cli("notes", "list")).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("You are not signed in."),
    });
    // The token itself is dead, not only forgotten.
    const replay = await fetch(new URL("/api/notes", worker.origin), {
      headers: { authorization: `Bearer ${saved.token}` },
    });
    expect(replay.status).toBe(401);
  });
});
