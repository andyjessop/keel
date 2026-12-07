---
name: keel-fix-performance
description: "Read this when a Keel user journey is slow or janky and the task is to find what costs time and make it faster. It shows how to measure the same interaction before and after a change and trace the delay across React rendering, selectors, the network, the Worker, database reads and live updates. Use it even when the symptom appears in the UI and the slow part is still unknown."
---

# Fix a slow journey

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Capture the original operation, data volume, environment, relative frequency and target. Record repeatable measurements with the same actor and state. Distinguish cold start, time to commit and time until a user sees it.
2. Trace the time across Redux/React, requests, Worker, SQL and fan-out. For rendering use `../keel-components/render-performance.md` and `../keel-state/selectors.md`. For database reads inspect the actual predicate, bounds, order and index under `../keel-storage/SKILL.md`. Measure the hottest object for coordination. Quantify snapshot bytes and subscribers for live updates.
3. Change the measured cause, preserving permissions, freshness and retry semantics. A cache or read model needs an owner and a tolerated lag.
4. Repeat the same measurement and user action with `../keel-verify/SKILL.md`. Report workload, observation count, before/after and remaining variation. Measure real geography on an authorised deployment where the promise depends on it.
