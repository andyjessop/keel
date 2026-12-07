import { stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { describe, expect, it } from "vitest";

import { serverOrigin } from "./server.ts";
import { configDirectory } from "./store.ts";
import { temporaryStore } from "./testing.ts";

const mode = async (path: string) => (await stat(path)).mode & 0o777;

describe("the sign-in file", () => {
  it.skipIf(process.platform === "win32")(
    "can be read only by its owner",
    async () => {
      const store = await temporaryStore("token-1");

      expect(await mode(store.path)).toBe(0o600);
      expect(await mode(dirname(store.path))).toBe(0o700);
    },
  );

  it("is reported, not ignored, when it is damaged", async () => {
    const store = await temporaryStore("token-1");
    await writeFile(store.path, "{");

    await expect(store.read()).rejects.toThrow("is damaged");
  });

  it.each([
    ["darwin", {}, "/home/ada/Library/Application Support/keel-notes"],
    ["linux", {}, "/home/ada/.config/keel-notes"],
    // biome-ignore lint/style/useNamingConvention: an environment variable's name.
    ["linux", { XDG_CONFIG_HOME: "/settings" }, "/settings/keel-notes"],
    // biome-ignore lint/style/useNamingConvention: an environment variable's name.
    ["win32", { APPDATA: "/roaming" }, "/roaming/keel-notes"],
    // biome-ignore lint/style/useNamingConvention: an environment variable's name.
    ["linux", { KEEL_NOTES_CLI_CONFIG_DIR: "/chosen" }, "/chosen"],
  ])("lives in the user's settings on %s", (platform, env, directory) => {
    expect(configDirectory(env, platform, "/home/ada")).toBe(directory);
  });
});

describe("the server address", () => {
  it.each([
    ["http://127.0.0.1:8787/", "http://127.0.0.1:8787"],
    ["http://localhost:5173", "http://localhost:5173"],
    ["https://notes.example.com/device", "https://notes.example.com"],
  ])("keeps the origin of %s", (value, origin) => {
    expect(serverOrigin(value)).toBe(origin);
  });

  it.each(["http://notes.example.com", "ftp://localhost", "not a url"])(
    "refuses %s",
    (value) => {
      expect(() => serverOrigin(value)).toThrow();
    },
  );
});
