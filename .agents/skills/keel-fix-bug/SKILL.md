---
name: keel-fix-bug
description: "Read this when an existing Keel feature does the wrong thing and the user wants it fixed. It takes the reported action from a reproducible failure through finding the first component that gives the wrong result, correcting the owning code and repeating the original journey in the running app. It tells you where to add a regression check when the fault could be in the browser, a shared contract, a permission check or a write. If the request ends at a reliable reproduction, use keel-reproduce."
---

# Fix a bug

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Use `../keel-reproduce/SKILL.md` before editing. Record expected, observed, principal and release.
2. Locate the first component whose input is correct and output wrong. Use `../keel-contracts/SKILL.md` for a wire failure, `../keel-storage/SKILL.md` for stale or conflicting writes, and `../keel-state/SKILL.md` for a Redux transition. Load the relevant capability when the fault lies elsewhere.
3. Write the narrowest regression that can distinguish the fault. For a client state bug see it fail in a store test. For a storage race use its real engine. For an access failure repeat with both authorised and excluded actors.
4. Correct the owner and all affected adapters. Avoid compensating in the UI for a wrong or unauthorised server result.
5. Run both the focused regression and `../keel-verify/SKILL.md` on the original entry, data and trigger. Report the visible difference and the evidence scope.
