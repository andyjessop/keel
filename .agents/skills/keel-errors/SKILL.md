---
name: keel-errors
description: "Read this when a Keel operation can fail or be refused and you need to decide what the caller or user should see. It shows how a domain refusal becomes an HTTP Problem Details response under RFC 9457, a tool or socket result, and a useful message in the client with a request ID when available. Use it for invalid input, conflicting edits, denied access and failed requests, especially when an internal code or a generic error is reaching the screen."
---

# User-facing errors

A failure starts as a domain refusal on the Worker, becomes a public problem document, and arrives in the client as a `RequestError`. `problem-details.md` covers the Worker's half of that path. The rest of this skill is the client's half, which turns the `RequestError` into the sentence a user reads.

## When you need this

Use this skill whenever a failure can reach the screen: a request fails, a route can't resolve, a submission is refused. Load `../keel/SKILL.md` first if you haven't.

## Rules

- **K-12** Error text goes through `appFailure` or `userFacingDetail` with a fallback specific to the journey. Internal codes never reach the UI. Tests assert the text a user sees.

## The gate

`@keel/core/errors` has one gate, `userFacingDetail(raw, fallback)`. It returns the server's text when it reads as a sentence, and the fallback when it looks like an internal label: all capitals (`REQUEST_FAILED`), a socket label (`LIVE_SOCKET_CLOSED:4004`), a known token (`unauthenticated`), or empty. Its implementation and tests are `keel:packages/core/src/errors.ts` and `errors.test.ts`.

Request failures arrive as a `RequestError`, a plain object `{ status, code, detail, requestId }` (`../keel-endpoints/SKILL.md`). `detail` holds the server's own sentence from an `application/problem+json` document, and is empty for network failures, bad responses, error bodies of any other media type and anything else without one, so those always get the fallback. `isOutcomeUncertain(error)` says whether a failed mutation may still have happened (no reply, any 5xx or a timeout, an unreadable success). Such a failure is not a refusal: keep the user's draft and offer a retry (`../keel-endpoints/mutations.md`).

Everything that puts error text into state goes through it:

- **`appFailure(error, fallback)`** turns any failure into `{ detail, requestId }` for slice state. Use it in thunks, form `onSubmit` handlers and mutation error handling. Anything that isn't a `RequestError` gets the fallback and no request id.
- **Requirement helpers** pass their `message` and the server's detail through it before returning `failed` (`../keel-requirements/helpers.md`).

```ts
} catch (error) {
  return thunkApi.rejectWithValue(appFailure(error, "The note could not be archived."));
}
```

The notes example uses it in `archiveNote` and both forms' `onSubmit`, and its store tests check both cases: a server sentence that is shown, and an internal code that becomes the fallback.

Never put `error.message`, an RTK Query `error.data`, or a thrown string straight into state or props.

## Choosing a fallback

Write a fallback for each journey, saying what failed in the user's terms: "The notes could not be loaded.", "The note could not be archived.", "You could not be signed in." Never a generic "Something went wrong.", and never a code. Write validation messages as what to do: "Enter a name."

## Request ids

When the server returns a request id, it may be shown beside the message as a reference for support, such as "Reference: req-1a2b". Never show it in place of the message.

## Not found is not an error

A 404, or a live close with 4004, means the resource is gone or not yours to see. Route resolution reports it as `not-found`, never as a load error. A failure with no reply is the opposite: it says nothing about the resource, so it is a load failure the user can retry, and never "not found" (K-09).

## Testing

Assert the message a user would see, never the internal code. Fakes and test responses may use codes, but assertions on UI state may not. Cover at least one new failure path per change.

The `no-internal-ui-labels` lint rule fails when a UI string contains an internal label. To fix it, replace the label with copy, or route the value through `userFacingDetail`.

## Review checklist

- Every new `rejectWithValue`, error field in state, and requirement message goes through `appFailure`, `userFacingDetail` or a requirement helper.
- Each fallback names the journey.
- No code or socket label appears in any UI string or assertion on UI state.
- At least one new failure path has a test that asserts its copy.

## Done

Verify with `../keel-verify/SKILL.md`, producing at least one failure in the running app.
