import type { SQL } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core";

/** A Drizzle client over D1, keeping the D1 binding its batches need. */
export type Database = DrizzleD1Database & { $client: D1Database };

/** A Drizzle query builder (insert, update, delete) or a raw `sql` template. */
export type Statement = SQL | { toSQL(): { sql: string; params: unknown[] } };

const dialect = new SQLiteAsyncDialect();

/**
 * Runs the statements as one D1 batch: in order, in one implicit
 * transaction, so any statement that fails undoes all of them.
 *
 * Drizzle's own `db.batch` cannot take a raw `sql` template, and the guarded
 * receipt insert needs one (an INSERT ... SELECT with a WHERE guard), so each
 * statement is turned into SQL plus parameters here and handed to D1's batch.
 */
export async function runBatch(
  db: Database,
  statements: readonly Statement[],
): Promise<void> {
  const d1 = db.$client;
  await d1.batch(
    statements.map((statement) => {
      const query =
        "toSQL" in statement
          ? statement.toSQL()
          : dialect.sqlToQuery(statement);
      return d1.prepare(query.sql).bind(...query.params);
    }),
  );
}
