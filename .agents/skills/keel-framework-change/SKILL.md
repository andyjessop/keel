---
name: keel-framework-change
description: "Read this when the work changes Keel itself in the framework repository, including a shared package, a protocol, the starter, the Notes reference app or the skills distributed to other applications. It explains which implementation, examples, contract checks and instructions must move together so that an application following a published skill gets code from the same Keel revision. Use it when maintaining or preparing a release of the framework. For dependency or configuration work in a generated app, use keel-maintain."
---

# Change the framework

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. Work in the Keel repository. Record the branch and commit you are changing. Identify the promise, owning rule, public exports, affected packages and the starter or Notes journey that demonstrates the change. For a contribution use `../keel-propose-convention/SKILL.md`.
2. Change the implementation with the smallest reference slice or fixture demonstrating it. Evolve packages, starter and Notes in step where the capability crosses them. Demonstrate the capability through its normal application entry. Exercise the declared wire and stored shapes with valid and invalid examples.
3. Update root rules without recycling numbers, owning skills, package documents, runnable reference and discovery links in the same revision. Adjust the boundary lint and skill checker for new locations and examples. Ensure the starter builds without importing product code from Notes.
4. Run the repository's `npm run check`. Verify all skill links and new paths, boot a fresh app and exercise the changed journey against a freshly initialised local Worker. Follow `../keel-maintain/upstream.md` for platform pins; use `../keel-verify/SKILL.md` for live proof.
5. Publish only supported capabilities from a clean authorised release commit. The publishing step replaces the local marker with the exact source SHA. Ensure the Skillfiles copy actually includes every referenced resource, including nested examples. Check discovery from an installed app. A skill whose reference is incomplete stays in the design bundle until its release gate is met.

## Write a description an agent can choose from

The agent deciding whether to open a skill may have only its name, its description and the user's request. Write for that decision. Use the following procedure when adding a skill or changing what it does.

1. **Find the reason to open it.** Read the skill and the part of the parent workflow that calls it. Write down what the agent knows when it arrives, the decision or task these instructions help it complete, and what it should have when it leaves. Check that the body actually delivers that result. For the root skill, identify what the other skills already assume the agent knows.
2. **Choose two requests that separate it from its nearest neighbour.** Write one in a developer's words that calls for this skill. Change one fact so a different skill becomes the right next choice. Record both expected choices before drafting. For a capability used inside a larger workflow, make clear whether the request is to deliver the whole feature or to solve that particular part.
3. **Write the description from those answers.** Put the recognisable situation and the Keel scope in the opening sentence. Explain the decision the reader will be able to make or the outcome they can produce. Include a concrete example when the distinction would otherwise be hard to see. Mention a neighbouring skill when the user’s wording could reasonably select either one. Keep going while a sentence adds information the agent needs to choose.
4. **Try the descriptions without the bodies.** Give another reader the requests and the catalogue of names and descriptions. Ask which skill they would open first, which one they would use next if the root is a prerequisite, and which words made that choice clear. Include an unrelated project using the same technology. For the root skill also ask why it is needed before a specialist, how it applies when the task starts inside the Worker workspace and when the root alone answers the question.
5. **Correct the precise ambiguity and repeat.** If the reader needs the body to choose, selects the wrong neighbour or cannot say what reading the skill gives them, find the missing condition and rewrite that part. If the body disagrees with the description, correct the claim or explicitly revisit the skill's scope. Rerun the affected pair, parse the frontmatter and check the library's description limit before release.

Use [`selection-examples.md`](selection-examples.md) for a set of requests with a separate answer key. When changing one description, start with the requests for it and its nearest neighbour.

For example, consider the request “Two people can claim the last seat.” If the team has yet to decide what confirmation promises or who owns the claim, read `keel-plan-slice`. If that decision is agreed and the task is to write a transaction that permits one winner, read `keel-storage`. The words “last seat” are identical in both requests. Knowing what has already been decided tells the agent which instructions it needs.

## Skillfiles release hand-off

Build distribution files recursively at the release SHA. For each skill, send its complete file set through the authorised Skillfiles write path; omitting an existing file removes it from the new version. Include a human-readable reason and use the read version as expected_version when updating. Record the individual skill versions in one release manifest. Check that the root and all linked capabilities correspond to that release before advertising it. Release the routing entry after the dependencies are ready. If a nested file is unavailable from the registry, read it from the same verified Keel commit.

For changes to `@keel/ds`, use `../keel-ds-contribute/SKILL.md`. The catalogue and pilot demonstrate reusable UI behaviour. Starter and Notes demonstrate its use with the application and Worker. Move the relevant example, test, export and skill together.
