# The devtools recorder

`@keel/devtools` records what the store sees. It sits outside Redux and React: a store enhancer taps the actions the reducers receive, and the recorder never dispatches, subscribes or renders. It records actions, state snapshots and, for people's captures, a compact snapshot of the page's HTML. It always keeps a window of recent actions in memory, so you can capture after the fact, and it can also make a recording that survives page reloads. Secrets are redacted in two ways. A string under a key whose name looks secret (`token`, `password`, `secret`, `apiKey`, `cookie` and the like) is replaced whole. And in any recorded string that holds a URL, whether in an action, the state, the HTML snapshot or the recorder's own `u` fields (which come from the address bar), the value of each query or fragment parameter whose name looks secret is replaced, by the same rule: `/reset-password?token=abc123&step=2` is recorded as `/reset-password?token=<r:6>&step=2`, so the capture still shows which page it was.

An app creates one recorder in `src/recorder.ts`, passes its `enhancer` to the store, and installs it in `src/main.tsx`, as `keel:apps/starter/apps/web/src/main.tsx` does. The store tests' harness gives each test its own recorder, so `app.actions()` and `app.capture()` in a test produce the same format as the browser.

## In the browser, for agents

In a development build, `main.tsx` calls `installDevtoolsGlobal(recorder)`, which puts a `keel` object on `window`:

| Call | Returns |
| --- | --- |
| `keel.actions()` | Every action type the store still holds, oldest first. |
| `keel.capture()` | The same window as JSON Lines, ending with the current state. |
| `keel.state()` | The store's current state. |
| `keel.start()`, `keel.stop()` | A recording that survives reloads; `stop()` returns it as JSON Lines. |
| `keel.clear()` | Forgets everything recorded so far. |

Run these through your browser tool's JavaScript runner, after taking the steps that show the bug. Start with `keel.actions()`, which reads as the story of what happened: for example, a rejected session query, then a router commit to `signIn`, means the user was sent to sign in because the session check failed. Then read `keel.state()` for the values at the end, or `keel.capture()` for each action's payload. If `keel` is undefined, the build isn't a development build, or the app doesn't install the global.

## On the keyboard, for people

| Shortcut | Does |
| --- | --- |
| Alt+Shift+R | Start recording |
| Alt+Shift+S | Stop recording |
| Alt+Shift+C | Copy the recording (or, if none is running, the recent window) to the clipboard |
| Alt+Shift+X | Clear |

## Reading a capture

A capture is JSON Lines. The first line is a legend that names each short key. The keys that matter for reproducing a bug:

| Key | Means |
| --- | --- |
| `a` | Action type |
| `pl` | Payload |
| `s` | State snapshot |
| `h` | HTML snapshot, in Jade/Pug syntax |
| `u` | URL |
| `t` | Time, epoch milliseconds |
| `e` | Event: `load`, `recStart`, `recStop`, `pagehide`, `capture`, `clear` |

`<r:N>` is a redacted string, or a redacted URL parameter value, of length N. `<+N>` means N characters were dropped, `<cut>` means the size cap was hit, and `<deep>` means the depth cap was hit.

To turn a capture into a test, read it in order. The router's `@@keel/router/COMMITTED` actions show each navigation, with the route in the payload. The `api/executeQuery` and `api/executeMutation` actions show requests and their outcomes, which become `app.http` set-up; `api/queries/queryResultPatched` shows a live snapshot, which becomes `app.live.push`. The remaining actions, the ones the UI dispatched (form actions, module actions), become `app.dispatch` calls. The last `s` shows the state the test should assert against.

Never paste a capture anywhere outside the bug report without reading it first. Redaction covers the usual key and URL parameter names, not every secret: a secret under an ordinary name, or inside free text that isn't a URL parameter, is recorded as it is.
