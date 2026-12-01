---
name: keel-requirements
description: "Read this when the question is what must be true before a Keel route can display its page. It shows how to declare a required session, loaded data or access to a resource, then render the correct loading, redirect, missing or failure state. Use it when a direct link behaves differently from navigating through a list, particularly when that list is filtered or paginated. For defining the URL or changing how links and browser history work, use keel-routing."
---

# Route requirements


Judge absence from a complete authoritative list only. A filtered page or stale projection cannot settle existence. Use the authorised detail lookup and its documented 404. Treat network failure separately.

## When you need this

Use this skill when a route must not show its page until something is true: the user is signed in, a list is loaded, the thing in the URL exists. Also use it when a page loads, redirects or reports not found wrongly. Load `../keel/SKILL.md` first if you haven't.

Keel has no admission function and no per-route loading code. Each route declares requirements, the framework starts them when the route commits, and one selector says whether the route is pending, ready, redirecting or failed. `concepts.md` explains the model and why it works this way. Read it the first time you use this skill. The implementation is `keel:packages/core/src/resolve.ts`, and its tests (`resolve.test.ts` beside it) show every behaviour described here.

## Rules

- **K-08** Requirements are declared in `src/requirements.ts`, and the app renders from the resolver's `select`. Guards never load data or decide access.
- **K-09** Existence may be judged from a complete authoritative list. Otherwise use the authorised lookup. A 404 is not found, never a load error.
- **K-12** Failure messages are user-facing copy specific to the journey.

## Tasks

| Task | Read |
| --- | --- |
| Understand pending, ready, redirect and failed, and how requirements are started and released | `concepts.md` |
| Add requirements to a route with `query`, `exists` or `prefetch` | `helpers.md` |
| Write a custom requirement, such as signed-in access with a redirect | `helpers.md` |
| Choose between `exists` and a detail `query` | `helpers.md` |
| Render loading and outcome panels | `rendering.md` |
| Test each outcome | `testing.md` |

## Review checklist

- Every route that needs data or access declares it in `src/requirements.ts`, and nothing loads route data elsewhere.
- Existence uses `exists` against a complete authoritative list when one exists. Detail data the page can show progressively is a `prefetch`.
- A `check` is a pure, cheap lookup with no side effects.
- Redirects use `router.replace`, so Back doesn't return to a page the user can't see.
- Each failure has a specific message, and each outcome the plan names has a store test.

## Done

Test each outcome as `testing.md` describes, then verify with `../keel-verify/SKILL.md`.
