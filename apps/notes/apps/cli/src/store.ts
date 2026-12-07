import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import { z } from "zod";

import { CliError } from "./errors.ts";

/** The one saved sign-in: a session token and the server that issued it. */
const savedSession = z.strictObject({
  url: z.url(),
  token: z.string().min(1),
});

export type SavedSession = z.infer<typeof savedSession>;

export interface SessionStore {
  readonly path: string;
  read(): Promise<SavedSession | null>;
  write(session: SavedSession): Promise<void>;
  remove(): Promise<void>;
}

/** Where this user's programs keep their settings. */
export function configDirectory(
  env: Record<string, string | undefined> = process.env,
  platform: string = process.platform,
  home: string = homedir(),
): string {
  if (env.KEEL_NOTES_CLI_CONFIG_DIR) {
    return env.KEEL_NOTES_CLI_CONFIG_DIR;
  }
  if (platform === "darwin") {
    return join(home, "Library", "Application Support", "keel-notes");
  }
  if (platform === "win32") {
    return join(env.APPDATA ?? join(home, "AppData", "Roaming"), "keel-notes");
  }
  return join(env.XDG_CONFIG_HOME ?? join(home, ".config"), "keel-notes");
}

/**
 * Keeps the sign-in in a file only its owner can read. It is written to a new
 * file first and renamed into place, so a reader never sees half of it.
 */
export function sessionStore(directory: string): SessionStore {
  const path = join(directory, "session.json");
  return {
    path,
    async read(): Promise<SavedSession | null> {
      let text: string;
      try {
        text = await readFile(path, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") {
          return null;
        }
        throw new CliError(`Could not read ${path}.`);
      }
      try {
        return savedSession.parse(JSON.parse(text));
      } catch {
        throw new CliError(
          `${path} is damaged. Delete it, then run keel-notes login.`,
        );
      }
    },
    async write(session: SavedSession): Promise<void> {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const temporary = `${path}.${randomUUID()}`;
      await writeFile(temporary, `${JSON.stringify(session)}\n`, {
        mode: 0o600,
        flag: "wx",
      });
      await rename(temporary, path);
    },
    async remove(): Promise<void> {
      await rm(path, { force: true });
    },
  };
}
