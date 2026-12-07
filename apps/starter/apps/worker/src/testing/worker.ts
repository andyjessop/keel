/// <reference types="vite/client" />
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unstable_startWorker } from "wrangler";

import { TEST_VARS } from "./database.ts";

const workerRoot = fileURLToPath(new URL("../..", import.meta.url).href);

/**
 * A real Worker in workerd, started by Wrangler's own programmatic API with
 * the same entry point and D1 migrations as `wrangler dev`. Use it for what
 * the in-process app (`createApp().request`) can't show: real HTTP, cookies a
 * client keeps, and a restart on the same data. The state directory persists,
 * so a test can stop the Worker and start it again on the same state.
 *
 * Wrangler.jsonc can't be used as it is: its assets directory is the web
 * build, which a test run may not have yet. This writes the same bindings
 * with an empty assets directory, and the variables a test needs. A module
 * that adds a binding to wrangler.jsonc adds it in `writeConfig` too.
 */
export interface TestWorker {
  /** `http://127.0.0.1:<port>`, the origin a browser would use. */
  origin: string;
  /** Where D1 keeps its SQLite file. */
  stateDir: string;
  /** Stops the Worker. The state stays for a restart. */
  stop(): Promise<void>;
  /** Stops the Worker if it is running and deletes the state. */
  dispose(): Promise<void>;
}

export interface StartOptions {
  /** Reuse the state of an earlier run. Omit it for an empty one. */
  stateDir?: string;
  /** Extra variables, such as a module's failure switches. */
  vars?: Record<string, string>;
}

function writeConfig(dir: string, vars: Record<string, string>): string {
  mkdirSync(join(dir, "assets"), { recursive: true });
  const config = {
    name: "keel-starter-test",
    main: join(workerRoot, "src/index.ts"),
    compatibility_date: "2026-11-29",
    assets: {
      directory: join(dir, "assets"),
      not_found_handling: "single-page-application",
      run_worker_first: ["/api/*"],
    },
    d1_databases: [
      {
        binding: "DB",
        database_name: "keel-starter",
        database_id: "00000000-0000-0000-0000-000000000000",
        migrations_dir: join(workerRoot, "migrations/d1/DB"),
      },
    ],
    vars: { ...TEST_VARS, ...vars },
  };
  const path = join(dir, "wrangler.json");
  writeFileSync(path, JSON.stringify(config));
  return path;
}

export async function startTestWorker(
  options: StartOptions = {},
): Promise<TestWorker> {
  const stateDir =
    options.stateDir ?? mkdtempSync(join(tmpdir(), "keel-worker-"));
  const config = writeConfig(stateDir, options.vars ?? {});
  const persist = join(stateDir, "state");
  if (options.stateDir === undefined) {
    // The same migrations `npm run db:migrate` applies, to an empty D1.
    const wrangler = join(
      dirname(createRequire(import.meta.url).resolve("wrangler/package.json")),
      "bin",
      "wrangler.js",
    );
    execFileSync(
      process.execPath,
      [
        wrangler,
        "d1",
        "migrations",
        "apply",
        "DB",
        "--local",
        "--config",
        config,
        "--persist-to",
        persist,
      ],
      { cwd: workerRoot, stdio: "ignore" },
    );
  }
  const worker = await unstable_startWorker({
    config,
    dev: {
      server: { hostname: "127.0.0.1", port: 0 },
      inspector: false,
      persist,
      logLevel: "error",
    },
  });
  await worker.ready;
  const url = await worker.url;
  let running = true;
  const stop = async (): Promise<void> => {
    if (running) {
      running = false;
      await worker.dispose();
    }
  };
  return {
    origin: url.origin,
    stateDir,
    stop,
    async dispose(): Promise<void> {
      await stop();
      rmSync(stateDir, { recursive: true, force: true });
    },
  };
}
