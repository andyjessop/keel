import { type DrizzleD1Database, drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";

import type { Bindings } from "../env.ts";
import type { Database } from "../modules/notes/public.ts";
import { user } from "../modules/session/public.ts";
import {
  fakeNotebookNamespace,
  type ObjectCall,
} from "./notebook-namespace.ts";
import { type FakeQueue, fakeQueue } from "./queue.ts";

// Every migration, in file-name order. They are the same files Wrangler
// applies to a real database.
const migrations = import.meta.glob("../../migrations/d1/DB/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

export const TEST_SECRETS = {
  BETTER_AUTH_SECRET: "test-only-better-auth-secret-0123456789abcdef",
  CSRF_SECRET: "test-only-csrf-secret-0123456789abcdef0123",
};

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
  /** What the notebook object double was told, in order. */
  objectCalls: ObjectCall[];
  /** What was sent to the events queue, which can be told to refuse. */
  events: FakeQueue;
  db: Database;
  dispose: () => Promise<void>;
}

/**
 * A real D1 database: Wrangler's `getPlatformProxy` starts workerd with the
 * binding from wrangler.jsonc, with in-memory storage. The migration SQL is
 * applied to it statement by statement, so a test starts from the schema the
 * migrations really produce on empty storage.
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
  const { namespace, calls } = fakeNotebookNamespace(d1);
  const events = fakeQueue();
  const env: Bindings = {
    ...proxy.env,
    NOTEBOOK: namespace,
    EVENTS: events.queue,
    ...TEST_SECRETS,
    TRUSTED_ORIGINS: "",
  };
  return {
    env,
    objectCalls: calls,
    events,
    db: drizzle(d1),
    dispose: () => proxy.dispose(),
  };
}

/** Inserts a user row directly, for tests of operations that don't need a sign-in. */
export async function insertUser(
  db: DrizzleD1Database,
  id: string,
): Promise<void> {
  await db.insert(user).values({ id, name: id, email: `${id}@example.test` });
}
