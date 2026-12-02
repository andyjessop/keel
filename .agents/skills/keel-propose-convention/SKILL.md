---
name: keel-propose-convention
description: "Read this when work in a Keel application has revealed a recurring decision or failure and you want to propose a convention that other Keel applications can discover. It helps you decide which part is reusable, find the existing skill that should own it and prepare a proposal backed by a working example and a way to verify it. Use this at the point of contributing experience from an app. Once the framework maintainer takes up the change, keel-framework-change explains how to release it."
---

# Contribute a convention

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Capture the working user journey, Keel pin, observed failure or repeated decision, and smallest reproducible case. Explain what belongs to this product and what a second application would need.
2. Search the pinned root skill and follow its capability links. Amend the existing owner first. Add a capability only with an identifiable scope, second use, public interface, maintainer and means of verifying it. See `contribution.md` for examples.
3. Draft the scope, affected rule, public contract, affected source files, reference change and proof. Link sanitised local evidence. Include a second use for a reusable module. Product policy can stay in its application.
4. Hand the proposed change to `../keel-framework-change/SKILL.md`. Change the reference implementation, owning skill, and fixtures at one revision. Ask a fresh agent to discover the new rule from a realistic task.
5. Give the user the proposal or local patch. Submit externally when requested. A release is discoverable when the root routes to one owner, Skillfiles resolves the matching revision and the reference proves the rule.
