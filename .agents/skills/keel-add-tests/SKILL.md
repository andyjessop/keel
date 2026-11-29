---
name: keel-add-tests
description: Adds store tests to existing behaviour in a Keel application that has none, or replaces tests that prove the wrong thing, checking that each test can fail and reporting coverage honestly. Use only in a Keel application (one that depends on @keel/core) when the task is test coverage itself, not a change in behaviour. Not for testing new work (keel-build-feature includes its tests) or reproducing a bug (keel-fix-bug).
---

# Add tests to existing behaviour

## When to use this skill

Use it when behaviour already exists without store tests, or its tests don't prove what they claim, and the task is to cover it. Don't change behaviour while doing this. If a test shows the behaviour is wrong, stop and report it as a bug, then fix it with `../keel-fix-bug/SKILL.md` if the user agrees.

## Steps

1. **Load `../keel/SKILL.md`.**
2. **List the behaviour.** Read the module's Redux side, its requirements, its endpoints and its forms. Write each journey and each failure as one plain sentence, such as "shows not found for a skill that isn't in the list".
3. **Load the capability skills** for the parts you're covering, for their testing guidance:
   - requirements: `../keel-requirements/testing.md`
   - forms: `../keel-forms/testing.md`
   - endpoints and live data: `../keel-store-tests/server-responses.md`
4. **Write the tests** with `../keel-store-tests/SKILL.md`, one per sentence from step 2.
5. **Check each test can fail.** Break the behaviour on purpose, watch the test fail on its assertion, then restore the code exactly.
6. **Report coverage honestly.** Say what is covered, and list what is still uncovered and why. Never add coverage-ignore comments.
7. **Verify** with `../keel-verify/SKILL.md`.

## Done

Done when every sentence from step 2 has a test that has been seen to fail, and what remains uncovered is listed.
