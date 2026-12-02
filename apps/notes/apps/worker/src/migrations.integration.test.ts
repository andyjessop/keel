import { getTableConfig } from "drizzle-orm/sqlite-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import * as activitySchema from "./modules/activity/schema.ts";
import * as eventsSchema from "./modules/events/schema.ts";
import * as notebooksSchema from "./modules/notebooks/schema.ts";
import * as notesSchema from "./modules/notes/schema.ts";
import * as sessionSchema from "./modules/session/schema.ts";
import {
  applyMigrations,
  createTestDatabase,
  type TestDatabase,
} from "./testing/database.ts";

let database: TestDatabase;
beforeAll(async () => {
  // Empty storage plus the committed migration SQL: nothing else.
  database = await createTestDatabase();
});
afterAll(() => database.dispose());

describe("migrations on empty storage", () => {
  it("create every table and column the Drizzle schema declares", async () => {
    const tables = Object.values({
      ...sessionSchema,
      ...notebooksSchema,
      ...notesSchema,
      ...eventsSchema,
      ...activitySchema,
    }).filter(
      (value) =>
        typeof value === "object" && value !== null && "getSQL" in value,
    );
    expect(tables.length).toBe(14);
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

describe("the shared-notebooks migration", () => {
  it("gives a notebook that already holds notes its owner's name and revision zero", async () => {
    // Build the database as it was before sharing, with a note in it.
    const old = await createTestDatabase({
      only: (file) => file.includes("0000_"),
    });
    try {
      const { DB } = old.env;
      await DB.prepare(
        "INSERT INTO user (id, name, email) VALUES ('ada', 'Ada', 'ada@x.test')",
      ).run();
      await DB.prepare(
        "INSERT INTO notebook (id, created_at) VALUES ('personal-ada', 1)",
      ).run();
      await DB.prepare(
        "INSERT INTO notebook_member (notebook_id, user_id, role, created_at) VALUES ('personal-ada', 'ada', 'owner', 1)",
      ).run();
      await DB.prepare(
        "INSERT INTO note (id, notebook_id, title, body, revision, last_event_id, created_at, updated_at) VALUES ('n1', 'personal-ada', 'Kept', '', 1, 'e', 1, 1)",
      ).run();

      await applyMigrations(DB, (file) => !file.includes("0000_"));

      const notebook = await DB.prepare(
        "SELECT name, revision, members_revision AS membersRevision FROM notebook WHERE id = 'personal-ada'",
      ).first();
      expect(notebook).toEqual({
        name: "Ada's notes",
        revision: 0,
        membersRevision: 0,
      });
      const member = await DB.prepare(
        "SELECT role FROM notebook_member WHERE notebook_id = 'personal-ada'",
      ).first();
      expect(member).toEqual({ role: "owner" });
      const note = await DB.prepare(
        "SELECT title FROM note WHERE id = 'n1'",
      ).first();
      expect(note).toEqual({ title: "Kept" });
    } finally {
      await old.dispose();
    }
  });

  it("lets the database refuse a second owner and an unknown role", async () => {
    const { DB } = database.env;
    for (const id of ["a", "b", "c"]) {
      await DB.prepare("INSERT INTO user (id, name, email) VALUES (?, ?, ?)")
        .bind(`rule_${id}`, id, `rule_${id}@x.test`)
        .run();
    }
    await DB.prepare(
      "INSERT INTO notebook (id, created_at) VALUES ('rules', 1)",
    ).run();
    const add = (userId: string, role: string) =>
      DB.prepare(
        "INSERT INTO notebook_member (notebook_id, user_id, role, created_at) VALUES ('rules', ?, ?, 1)",
      )
        .bind(userId, role)
        .run();
    await expect(add("rule_a", "owner")).resolves.toBeDefined();
    await expect(add("rule_b", "owner")).rejects.toThrow();
    await expect(add("rule_b", "editor")).rejects.toThrow();
    await expect(add("rule_b", "member")).resolves.toBeDefined();
    await expect(add("rule_c", "member")).resolves.toBeDefined();
  });
});

describe("the note-events migration", () => {
  it("leaves existing notes alone and starts the outbox and the activity empty", async () => {
    const old = await createTestDatabase({
      only: (file) => !file.includes("0002_"),
    });
    try {
      const { DB } = old.env;
      await DB.prepare(
        "INSERT INTO user (id, name, email) VALUES ('ada', 'Ada', 'ada@x.test')",
      ).run();
      await DB.prepare(
        "INSERT INTO notebook (id, name, revision, created_at) VALUES ('personal-ada', 'Ada''s notes', 7, 1)",
      ).run();
      await DB.prepare(
        "INSERT INTO note (id, notebook_id, title, body, revision, last_event_id, created_at, updated_at) VALUES ('n1', 'personal-ada', 'Kept', '', 3, 'e', 1, 1)",
      ).run();

      await applyMigrations(DB, (file) => file.includes("0002_"));

      for (const table of [
        "event_outbox",
        "processed_event",
        "event_quarantine",
        "activity_event",
        "activity_cursor",
      ]) {
        const row = await DB.prepare(
          `SELECT COUNT(*) AS n FROM ${table}`,
        ).first<{ n: number }>();
        expect(row?.n, table).toBe(0);
      }
      const notebook = await DB.prepare(
        "SELECT revision FROM notebook WHERE id = 'personal-ada'",
      ).first();
      expect(notebook).toEqual({ revision: 7 });
      const note = await DB.prepare(
        "SELECT title, revision FROM note WHERE id = 'n1'",
      ).first();
      expect(note).toEqual({ title: "Kept", revision: 3 });
    } finally {
      await old.dispose();
    }
  });
});
