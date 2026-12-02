---
name: keel-add-tests
description: "Read this when existing Keel behaviour needs regression coverage and the task is to add or improve that coverage. It helps you choose the cheapest test that can actually observe the failure, whether it needs the Redux store, a browser, a contract fixture, a database or a backend transition. It then shows how to demonstrate that the test fails for the intended reason. If you already know the regression belongs in a client store test, keel-store-tests gives the harness instructions."
---

# Add focused regression coverage

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Name the specific existing behaviour and the regression that should make a check fail. Inspect the nearest existing checks. Choose an observation at the lowest level that includes the failing mechanism.
2. For client intentions and selectors use `../keel-store-tests/SKILL.md`; for a visible interaction use `../keel-components/SKILL.md`. Use accepted and rejected examples of the shared contract, a real local database for atomicity, and the transition table for backend lifecycles. Mock external collaborators only outside the claim. Notes shows each layer: store tests beside each web module (`keel:apps/notes/apps/web/src/modules/notes/notes.store.test.ts`), accepted and rejected shapes beside each contract (`keel:apps/notes/packages/contracts/src/notes/notes.test.ts`), and Worker integration tests that run the real operations against a local D1 created from the migration files (`keel:apps/notes/apps/worker/src/modules/notes/notes.integration.test.ts`, with the shared harness in `keel:apps/notes/apps/worker/src/testing/database.ts`).
3. Arrange the relevant state, act through the supported entry and assert the resulting value or refusal. Confirm a deliberate local break fails for the intended reason and restore it. Do not retain a test whose assertion merely mirrors a stub.
4. Run the affected suite and `../keel-verify/SKILL.md` to the scope of the change. Report what the test would catch and whether the product was independently exercised.

For a DS widget with competing events, follow `../keel-ds-state-machines/SKILL.md`. Assert visible state, submitted value and effects in a browser. Use store or Worker tests separately for the decisions those owners make.
