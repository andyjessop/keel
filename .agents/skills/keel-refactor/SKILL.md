---
name: keel-refactor
description: "Read this when the task is to reorganise existing Keel code while preserving what users and other callers can do. It shows how to move or split a module behind its public interface, identify affected callers and establish observations you can compare before and after the move. Use it when a structural change must preserve a client interaction, the declared wire format or an operation’s storage guarantees."
---

# Refactor a slice

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Identify the responsibility to move, its public entry, consumers and the observable journeys that must stay equivalent. Capture one example through each affected entry before editing.
2. For module boundaries follow `../keel-modules/SKILL.md`. Keep internal state, SQL and provider details behind the owner. Update all internal consumers together. Change the module and its in-repository callers together. Keep the product promise and its public outcomes observable throughout.
3. For client splits use `../keel-modules/layout.md` and `../keel-state/SKILL.md`. Keep root composition thin and preserve selector identity and route behaviour. Use client store tests, contract fixtures or integration checks against freshly initialised storage as the safety net relevant to the move.
4. Run `../keel-verify/SKILL.md` and compare the same product observations. If a promise needs to change, take that decision to `../keel-plan-slice/SKILL.md` before continuing.
