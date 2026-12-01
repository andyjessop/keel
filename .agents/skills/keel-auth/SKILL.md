---
name: keel-auth
description: "Read this when a Keel app needs to establish who is calling, decide whether that caller may act on a particular resource, or withdraw access they previously held. It covers browser sessions with Better Auth, service credentials and delegated access, including calls through HTTP, WebSockets and MCP. It shows where to resolve the caller, where the owning operation must check permission, and how to verify that retrying an old command or reconnecting a socket cannot bypass revocation."
---

# Authenticate a caller and enforce access

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Identify each entry's caller and audience. Use Better Auth with Drizzle and D1 for app-owned accounts and sessions. Choose identity provider, passkey or email flow from the PRD. For service credentials bind the integration and scope. For delegated OAuth bind client and user grant, audience, expiry and scope.
2. Resolve a small trusted actor from validated credentials. Pass it separately to the operation. Do not admit claimed actor, owner or team from the request as authority. The operation establishes current permission at its authoritative data owner, including on retries.
3. Apply `access-by-surface.md`. Keep public error and concealment policy consistent. Keep HTTP status, tool formatting and socket close codes in their adapters.
4. Keep secrets in the Worker secret store, session cookies HttpOnly and deployed cookies Secure. The browser caches the public session in Redux. Clear identity-bound caches and active subscriptions on sign-out or identity change.
5. Sign in through the real flow in separate sessions, read your own object, try someone else's and revoke an existing permission. Replay a previous command, call the tool and reconnect the socket as applicable. Record what each actor saw with `../keel-verify/SKILL.md`.
