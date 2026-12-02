import { drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";

import type { Database } from "../database.ts";
import type { Bindings } from "../env.ts";

// Every migration, in file-name order. They are the same files Wrangler
// applies to a real database.
const migrations = import.meta.glob("../../migrations/d1/DB/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/**
 * The secrets and variables a test gives the Worker, in place of `.dev.vars`.
 * A module that needs one adds it here, so the in-process app and the real
 * Worker (`worker.ts`) start with the same values.
 */
export const TEST_VARS: Record<string, string> = {};

/**
 * Applies the migration files, in file-name order, to a database. `only`
 * picks which ones: a test of an upgrade applies the early ones, adds data
 * the old schema allowed, then applies the rest.
 */
export async function applyMigrations(
  d1: D1Database,
  only: (file: string) => boolean = () => true,
): Promise<void> {
  for (const file of Object.keys(migrations).sort().filter(only)) {
    for (const statement of (migrations[file] ?? "").split(
      "--> statement-breakpoint",
    )) {
      if (statement.trim()) {
        await d1.prepare(statement.trim()).run();
      }
    }
  }
}

export interface TestDatabase {
  env: Bindings;
  db: Database;
  dispose: () => Promise<void>;
}

/**
 * A real D1 database: Wrangler's `getPlatformProxy` starts workerd with the
 * binding from wrangler.jsonc, with in-memory storage. The migration SQL is
 * applied to it statement by statement, so a test starts from the schema the
 * migrations really produce on empty storage. Bindings a module adds to
 * wrangler.jsonc come through the proxy; a test that needs a stand-in for one
 * (a queue it can inspect) adds it to `env` here.
 */
export async function createTestDatabase(
  options: { only?: (file: string) => boolean } = {},
): Promise<TestDatabase> {
  const proxy = await getPlatformProxy<Bindings>({
    configPath: new URL("../../wrangler.jsonc", import.meta.url).pathname,
    persist: false,
  });
  const d1 = proxy.env.DB;
  await applyMigrations(d1, options.only);
  const env = { ...proxy.env, ...TEST_VARS } as Bindings;
  return {
    env,
    db: drizzle(d1),
    dispose: () => proxy.dispose(),
  };
}
