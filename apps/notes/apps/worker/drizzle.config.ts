import { defineConfig } from "drizzle-kit";

// Generates the ordered D1 migration history from every module's schema.
// Run `npm run db:generate -w @keel-notes/worker -- --name <what-changed>`,
// review the SQL, and commit it. Wrangler applies it; drizzle-kit never
// connects to a database here.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/modules/*/schema.ts",
  out: "./migrations/d1/DB",
});
