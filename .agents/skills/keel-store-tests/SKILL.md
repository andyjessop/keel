---
name: keel-store-tests
description: Writes and runs store tests in a Keel application with the @keel/test harness, proving behaviour in Node through the real store and router by navigating, dispatching, awaiting state and asserting through selectors. Use only in a Keel application (one that depends on @keel/core) whenever behaviour needs proving, whether building, fixing, refactoring or adding coverage. Not for React component tests (see keel-components).
---

# Store tests

## When to use this skill

Use it whenever behaviour needs proving. Store tests are Keel's main evidence that anything works (K-14): they run the production store with the real router in Node, with the network faked at the HTTP and WebSocket boundary. React tests and browser checks don't replace them. Load `../keel/SKILL.md` first if you haven't.

## The harness

Each app binds the framework's harness to its own store in `src/test/harness.ts`, as `keel:apps/starter/src/test/harness.ts` does:

```ts
import { createTestHarness } from "@keel/test";
import { createTestRouter } from "../router.ts";
import { createAppStore } from "../store.ts";

export const createAppTestHarness = () =>
  createTestHarness({ createRouter: createTestRouter, createStore: createAppStore });
```

The harness calls the app's own `createAppStore` with a router made by `createTestRouter` (no browser), the fixed origin `http://keel.test`, a `fetch` that Nock intercepts, a fake live client, and a recorder for this test only. So the test runs the production store, with only the outside world replaced. No test can reach the network: a request nothing was set up to answer fails the test. The harness object has:

| Member | Does |
| --- | --- |
| `navigate(name, args?)` | Dispatches a navigation, typed like `router.navigate`, and waits until the router has committed it. |
| `navigateToUrl(url)` | The same for a raw URL, as if the user typed it. Use it for unknown addresses and malformed query strings. |
| `dispatch(action)` | The store's dispatch. |
| `getState()` | The current state. |
| `expectState(assertion, { timeoutMs? })` | Re-runs `assertion(state)` after every dispatch until it passes. After the timeout (default 2 seconds) it fails with the last assertion error plus the last thirty actions the store saw. It fails straight away if the app made a request nothing answered. |
| `http` | A Nock scope for the test origin, such as `app.http.get("/api/notes").reply(200, body)`. |
| `live` | The fake live client: `push(path, data)`, `close(path, code)`, `isOpen(path)`. |
| `actions()` | The type of every action the store has seen in this test, in order. |
| `capture()` | Every action with its payload, and the current state, as JSON Lines in the same format as a browser capture (`../keel-reproduce/recorder.md`). |
| `dispose()` | Stops interception, closes sockets, and throws if any request went unanswered. |

Because the router has no browser, nothing in a store test loads a real document. When the app leaves with `router.leave`, assert `state.router.departure`, which holds the URL and history mode it asked for (`../keel-routing/navigation.md`).

The implementation and its own tests are `keel:packages/test/src/index.ts` and `harness.test.ts`.

## The shape of every store test

1. Create the harness and dispose of it when the test ends.
2. Set up the server's responses with `http`, and the live data with `live`.
3. Navigate to the route the behaviour belongs to, and wait until its resolution is `ready` before going on. The route decides which requirements, data and listeners are active, and the page wouldn't have rendered before then, so data it relies on (such as a CSRF token from the session) may not be in the store yet.
4. Dispatch the actions the UI would dispatch, once each, outside any wait.
5. Await the outcome with `expectState`. Synchronous reducer changes can be asserted straight after the dispatch.
6. Assert through the production selectors the UI uses.

```ts
it("shows not found for a note that isn't in the list", async () => {
  const app = createAppTestHarness();
  onTestFinished(() => app.dispose());
  app.http.get("/api/session").reply(200, session);
  app.live.push("/v1/live/notes", notes);

  await app.navigate("notes.detail", { params: { noteId: "missing" } });

  await app.expectState((state) => {
    expect(selectRouteResolution(state)).toEqual({
      status: "failed",
      reason: "not-found",
      message: "This note could not be found.",
    });
  });
});
```

Name each test after what the user would see happen, in plain words. Put the file beside the behaviour it proves, as `<topic>.store.test.ts`. Keep shared server responses in `src/test/fixtures.ts`, as `keel:apps/notes/src/test/fixtures.ts` does, and wrap common set-up (such as "signed in, with the notes list") in a small helper in the test file. `keel:apps/notes/src/modules/notes/notes.store.test.ts` is a full example.

## Tests written to answer a question

A store test is cheap enough to write on the fly when you need to know how the app behaves, rather than to prove a change: navigate, dispatch, then read `app.getState()`, `app.actions()` or `app.capture()`. Delete it afterwards, or keep it if the answer is worth guarding.

## See the test fail for the right reason

A test that has never failed proves nothing. For every new test, break the behaviour it covers on purpose (return the wrong value, skip the dispatch), run the test, and check that it fails with an assertion about that behaviour, not with a set-up error. Then restore the code. Check the fixture data can tell right from wrong, too: a sorting test whose data is already in both orders passes whether sorting works or not.

## Never

- Sleep, poll in a loop, or flush microtasks to wait. Use `expectState`.
- Use a mock store, build a store by hand, or copy the middleware list.
- Render components or use DOM libraries in a store test.
- Let a request reach the network.
- Assert internal error codes. Assert the message the user would see (K-12).
- Add coverage-ignore comments or coverage thresholds that would need them.

## Further reading in this skill

| File | Read it when |
| --- | --- |
| `server-responses.md` | You need error responses, a response held back to observe a loading state, a sequence of responses, request body checks, or live snapshots and closes. |

Testing route resolution outcomes is in `../keel-requirements/testing.md`. Testing forms is in `../keel-forms/testing.md`.

## Commands

```sh
npx vitest run --config vitest.store.config.ts src/modules/notes/notes.store.test.ts     # one file
npx vitest run --config vitest.store.config.ts                                          # all store tests
npm run test                                                                             # typecheck, unit and store tests
```

Report the commands you ran and their exit status.
