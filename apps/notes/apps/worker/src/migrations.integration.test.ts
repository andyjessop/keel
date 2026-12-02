import { getTableConfig } from "drizzle-orm/sqlite-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import * as notesSchema from "./modules/notes/schema.ts";
import * as sessionSchema from "./modules/session/schema.ts";
import { createTestDatabase, type TestDatabase } from "./testing/database.ts";

let database: TestDatabase;
beforeAll(async () => {
  // Empty storage plus the committed migration SQL: nothing else.
  database = await createTestDatabase();
});
afterAll(() => database.dispose());

describe("migrations on empty storage", () => {
  it("create every table and column the Drizzle schema declares", async () => {
    const tables = Object.values({ ...sessionSchema, ...notesSchema }).filter(
      (value) =>
        typeof value === "object" && value !== null && "getSQL" in value,
    );
    expect(tables.length).toBe(8);
    for (const table of tables) {
      const config = getTableConfig(table as never);
      const info = await database.env.DB.prepare(
        `PRAGMA table_info(${JSON.stringify(config.name)})`,
      ).all<{ name: string }>();
      expect(info.results.map((column) => column.name).sort()).toEqual(
        config.columns.map((column) => column.name).sort(),
      );
    }
  });

  it("enforce the note rules in the database, not just in code", async () => {
    const { DB } = database.env;
    await DB.prepare(
      "INSERT INTO user (id, name, email) VALUES ('u', 'u', 'u@x.test')",
    ).run();
    await DB.prepare(
      "INSERT INTO notebook (id, created_at) VALUES ('nb', 1)",
    ).run();
    const insert = (title: string, revision: number) =>
      DB.prepare(
        "INSERT INTO note (id, notebook_id, title, body, revision, last_event_id, created_at, updated_at) VALUES (?, 'nb', ?, '', ?, 'e', 1, 1)",
      )
        .bind(crypto.randomUUID(), title, revision)
        .run();
    await expect(insert("", 1)).rejects.toThrow();
    await expect(insert("x".repeat(201), 1)).rejects.toThrow();
    await expect(insert("ok", -1)).rejects.toThrow();
    await expect(insert("ok", 0)).resolves.toBeDefined();
  });
});
