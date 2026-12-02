---
name: keel-routing
description: "Read this when adding a URL to a Keel application or changing how a user navigates. It shows where to declare routes, match them to pages, build links, update typed query parameters and use the router so Back, redirects and leaving the app behave correctly. Use it for questions about where a link goes or what appears in the address bar. If the URL already resolves and the question is whether its page has enough data or permission to render, use keel-requirements."
---

# Routing

## When you need this

Use this skill when you add a route, add or change query parameters, navigate from code, build a link, handle clicks on links inside other clickable things, or leave the app for another document. Load `../keel/SKILL.md` first if you haven't. What a route needs loaded before it shows is a separate skill, `../keel-requirements/SKILL.md`.

## Rules

- **K-07** One router. Navigation is a dispatched action, the route tree is data, each route has one page, and app code never touches `window.location`. Leaving the app with a full document load is `router.leave`.
- **K-08** Guards are used only for decisions that need no data, such as confirming unsaved changes.

## Tasks

| Task | Read |
| --- | --- |
| Add a route or a child route, with its page | `routes.md` |
| Add query parameters, with types and defaults | `routes.md` |
| Navigate, replace, change the query, or build a link | `navigation.md` |
| Handle links inside clickable rows | `navigation.md` |
| Leave the app: a fresh document after the user changes, an OAuth result, a download, an external page | `navigation.md` |
| Confirm before leaving a page with unsaved changes | `navigation.md` |
| Test navigation | `navigation.md` |

## Review checklist

- New routes are data only, with no components attached, and every route has a page in `pages.ts`.
- Shareable view state is in the route query, not copied into a slice.
- Navigation uses `router.navigate`, `router.replace` or `router.patchQuery`, never `window.location`.
- A full document load uses `router.leave`, and its store test asserts `state.router.departure`.
- Links use `router.href` so middle-click and copy-link work.
- No `stopPropagation()` on an in-app link without `preventDefault()` and a dispatched navigation.
- Guards don't load data or decide access.

## Done

Prove navigation behaviour with `../keel-store-tests/SKILL.md`, then verify with `../keel-verify/SKILL.md`.
