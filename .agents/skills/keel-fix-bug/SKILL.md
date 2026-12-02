---
name: keel-fix-bug
description: "Read this when an existing Keel feature does the wrong thing and the user wants it fixed. It takes the reported action from a reproducible failure through finding the first component that gives the wrong result, correcting the owning code and repeating the original journey in the running app. It tells you where to add a regression check when the fault could be in the browser, a shared contract, a permission check or a write. If the request ends at a reliable reproduction, use keel-reproduce."
---

# Fix a bug

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Use `../keel-reproduce/SKILL.md` before editing. Record expected, observed, principal and release.
2. Locate the first component whose input is correct and output wrong, by following the action from where the user started it. Then load the skill that owns that step:
   - wrong loading, not-found or redirect: `../keel-requirements/SKILL.md`
   - wrong data in the store, or a response handled wrongly: `../keel-endpoints/SKILL.md`, and `../keel-live/SKILL.md` when it arrives over a socket
   - a request, result or event whose shape differs between the two ends: `../keel-contracts/SKILL.md`
   - stale, conflicting, repeated or half-finished writes, including a file whose upload stops partway: `../keel-storage/SKILL.md`
   - someone who sees or does what they shouldn't, including a removed member who still receives updates: `../keel-auth/SKILL.md` and `../keel-live/SKILL.md`
   - an effect that never arrives or arrives twice: `../keel-events/SKILL.md`
   - an MCP tool's result: `../keel-mcp/SKILL.md`
   - wrong message text or an error shown wrongly: `../keel-errors/SKILL.md`
   - a Redux transition: `../keel-state/SKILL.md`; wrong form behaviour: `../keel-forms/SKILL.md`; wrong navigation or query values: `../keel-routing/SKILL.md`
   - a server lifecycle that acts on the wrong generation or after a restart: `../keel-backend-state/SKILL.md`

   In Notes, the two reports above have focused homes: the ordered removal of a member's socket is tested in `keel:apps/notes/apps/worker/src/modules/notebooks/coordinator.test.ts` and `keel:apps/notes/apps/worker/src/notebook-object.integration.test.ts`, and an interrupted attachment in `keel:apps/notes/apps/worker/src/attachments.integration.test.ts` (the Worker's reservation, finalisation and reclaim) and `keel:apps/notes/apps/web/src/modules/attachments/attachments.store.test.ts` (what the person sees and what a retry reuses).
3. Write the narrowest regression that can distinguish the fault. For a client state bug see it fail in a store test. For a storage race use its real engine. For an access failure repeat with both authorised and excluded actors.
4. Correct the owner and all affected adapters. Avoid compensating in the UI for a wrong or unauthorised server result.
5. Run both the focused regression and `../keel-verify/SKILL.md` on the original entry, data and trigger. Report the visible difference and the evidence scope.
