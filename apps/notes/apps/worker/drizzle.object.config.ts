import { defineConfig } from "drizzle-kit";

// Generates the SQL history for the tables inside a notebook's Durable Object.
// Run `npm run db:generate:object -w @keel-notes/worker -- --name <change>`.
// The result is applied by the object itself, once per new object, inside
// blockConcurrencyWhile (see `object.ts`). It is separate from the D1 history
// in drizzle.config.ts, and from Wrangler's class migrations in wrangler.jsonc.
export default defineConfig({
  dialect: "sqlite",
  driver: "durable-sqlite",
  schema: "./src/modules/notebooks/object-schema.ts",
  out: "./src/modules/notebooks/migrations",
});
