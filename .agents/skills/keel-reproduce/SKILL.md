---
name: keel-reproduce
description: Turns a bug report, or a recording from the @keel/devtools recorder, into a store test in a Keel application that fails because of the bug. Use only in a Keel application (one that depends on @keel/core) while fixing a bug, before changing any code. Not for writing tests of working behaviour (keel-store-tests).
---

# Reproduce a bug as a failing store test

## When to use this skill

Use it at the start of a bug fix, before changing code. The fix isn't trusted until a store test has failed because of the bug and then passed because of the fix. Load `../keel/SKILL.md` first if you haven't, and `../keel-store-tests/SKILL.md` for the harness.

## Steps

1. **Restate the bug** in this form: "on route R, after actions A, the store shows X, but it should show Y." If you can't fill in R, A, X and Y from the report, find out before going further, either from the user or by step 2.
2. **Observe it, if the steps aren't clear.** Run the app in a browser and reproduce the bug. In a development build, read the store's real history from the page with `keel.actions()`, `keel.state()` and `keel.capture()`, for example through your browser tool's JavaScript runner. A person can capture the same thing with Alt+Shift+C. `recorder.md` explains both and how to read a capture. The capture gives you the route, the exact actions in order with their payloads, and the state.
3. **Write the test.** Translate the restatement into the store-test shape:
   - the route becomes `app.navigate(...)`;
   - the server's responses become `app.http` and `app.live` set-up, copied from the capture's state where needed;
   - the user's actions become `app.dispatch(...)` calls, using the public action creators;
   - Y, the correct value, becomes the `expectState` assertion.
4. **Run it and check why it fails.** It must fail on the assertion about Y, showing X. If it fails for another reason, such as an unexpected request or a missing response, fix the test's set-up, not the code. Compare `app.actions()` in the test with the actions from the browser: where they first differ is where the test's set-up doesn't match what really happened.
5. **If it won't fail,** the bug probably depends on the order of events. Hold responses (see `../keel-store-tests/server-responses.md`) to recreate the order the capture shows. If it still won't fail with the state in the capture, compare the capture's state with what React drew. If the state was right and the screen was wrong, the bug is presentational, so say so and switch to `../keel-change-presentation/SKILL.md`.

## Done

Done when a store test fails on the assertion that captures the bug, and the failure message shows the wrong value the user reported.
