---
name: keel-storage
description: "Read this when a Keel operation needs to save data or files and you must make its guarantees hold under concurrent writes, retries or restarts. It shows how to implement the data owner with Drizzle and D1 or Durable Object SQLite, when R2 should hold the bytes, and how to initialise empty storage and page through growing collections. Use it for concrete questions such as how to prevent two callers claiming the same seat or how to recover a partially uploaded attachment. Use keel-plan-slice first if the product has yet to decide what those callers should experience."
---

# Implement the data owner

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Read `choose-an-owner.md`. Name the smallest unit whose facts need to commit together, its key, busiest instance and required reads. Give derived copies sources, permitted lag and rebuild paths.
2. Keep Drizzle definitions beside the owning module. Use an ordered migration stream per D1 binding. Register SQLite-backed Durable Object classes in Wrangler and initialise their SQL schema at the owning class. Class registration and table migrations have separate histories.
3. Follow `atomic-writes.md` for atomicity, replay and pagination. Commit outbox records with their originating write under `../keel-events/SKILL.md`.
4. For R2 reserve a stable key in the database, upload bounded bytes, verify expected size/integrity, and mark ready. Authorise downloads of ready objects. Retrying completes the same reservation; clean up abandoned unreferenced objects after expiry.
5. Create the initial Drizzle tables and constraints from empty D1 or fresh Durable Object SQLite. Apply the declared initialisation again, restart the Worker and confirm the same committed record, revision and retry receipt are readable.
6. Race two writers, lose a response and replay it, then restart and read. For a cursor exercise tied keys. For a file interrupt between stores, resume and compare bytes. Use `../keel-verify/SKILL.md`.
