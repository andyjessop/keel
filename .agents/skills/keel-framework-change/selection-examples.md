# Check whether an agent can choose the right Keel skill

Use these requests when a change to the descriptions could affect which skill an agent opens. Give the reader the current names and descriptions and the numbered requests. Keep the answer key and skill bodies out of view. Ask for the common prerequisite, the best next skill for each request and any cases where two choices look equally plausible. A reader may answer “none”.

This checks whether the descriptions convey the intended choice. Checking Skillfiles search ranking requires a separate run against a library containing those versions.

## Requests

1. Read this Keel PR against the agreed behaviour. Tell me which findings matter and what evidence is missing before we accept it.
2. Give readers of our Keel notebook the ability to share a private note with a colleague. Take it from the agreed story to something I can try.
3. Move an existing editor from a dialog into a drawer in our Keel app. Its fields, actions and save behaviour should stay exactly the same.
4. I generated a Keel app and need to refresh its Wrangler dependency. Check the generated binding types, lockfile and local setup, then show that an operation still works against an empty local environment.
5. We’ve agreed who owns bookings in our Keel app. How should the tables and writes be arranged so two simultaneous requests cannot both get the final seat?
6. In Keel I want the selected filter in the URL, with working Back navigation and links to the filtered view. Where do I define it?
7. Our Keel editor starts with values from the server. Two input fields depend on each other and submit can be cancelled. How should I wire this up?
8. In Keel I want to dispatch the same actions as the editor in Node, feed it a refusal from the server, and assert what the real client selector returns.
9. Give one area of our Keel app a denser dark theme. Which CSS layer and custom properties should supply the colours and spacing?
10. Once a Keel booking is confirmed, another module must issue one receipt, even if the notification arrives twice. What should the producer commit and what should the consumer remember?
11. I'm implementing a list of invoices in the Keel design system. How should its tabular rows align amounts, expose copy controls and offer row actions?
12. Explain CloudEvents for a standalone Python service. We don't use Keel.
13. Which signed-in person is an agent acting for in our Keel app, and where must we check they still have access when retrying a previous write?
14. An agent says this Keel change is finished. Start the local app like a developer would, try the two-user workflow yourself and tell me what actually happened.
15. A customer sent a recording of a disappearing draft in Keel. Give me repeatable steps and isolate the first point things go wrong. Leave fixing it for later.
16. We solved the same late-timer mistake in two apps built with Keel. How do I turn the working fix into a proposal for a rule that other apps can discover?
17. This is a React dashboard built on another framework. It also uses Redux and Cloudflare. Help me add a sign-in screen.
18. Saving an edit sometimes brings back the old title in our Keel app. Track down the cause, fix it and show the original flow now works.
19. We have an empty repo and an idea for a shared notebook. Use Keel, talk me through the decisions that matter, and get our first usable app running.
20. Move the existing Keel import feature into a smaller module without changing what existing callers can do or the files they already uploaded.
21. A Keel Worker restarts between reserving a place and its expiry. How should it remember which transitions are still legal when it wakes?
22. I maintain Keel itself. Change its shared wire parser and work out which reference application, stable interfaces and published guidance must move with it.
23. The shared wire shapes for our Keel invoice are agreed. How do I connect the browser's save request to the Worker and make the operation appear in the generated HTTP API reference?
24. A Keel user opens a bookmarked note. It’s accessible but isn't on the first page of the list. What should decide whether the page is ready, missing or waiting?
25. How should I split this Keel React page into components and decide what each receives as props and what it reads from the store itself?
26. The Keel notebook takes two seconds to appear. We don't know whether time is going into drawing the page or fetching data. Find the cause and make it faster.
27. This Keel behaviour already works, but nothing catches a regression. Decide where a test could actually observe it and add that coverage.
28. I just opened an app that depends on @keel/core. How do I work out which copy of the framework instructions applies here?
29. Two people can try to claim the last seat. Before anyone builds this in our Keel app, help me decide who settles the claim and how we'll tell whether it worked.
30. Our Keel browser and Worker disagree over what 'saved' means. Define what each side may send and receive before either team writes its handler.
31. In our Keel app the rule for cancelling a booking is copied into the browser API handler and the agent tool. Decide where that rule and its dependencies should live.
32. In the Keel client the edit can be pending, cancelled or refused. I need to design what the browser remembers and how different screens read it.
33. A stale edit in Keel currently shows an opaque code. Specify how the refusal should reach the user, including what they see and what to give support.
34. Two Keel users have the same notebook open. How should the second see edits and recover the changes missed while their laptop slept?
35. An assistant connected to our Keel service should discover the existing rename operation and call it as its signed-in user. How should the service advertise the arguments and return a refusal?

36. Use the existing Keel remote picker on our screen and connect its accepted ID to a form.
37. Add a reusable filter composition and public export to the shared Keel UI package.
38. Does the clipboard button inside @keel/ds need to remember an in-flight write when its value is replaced?

## Answer key

For a Keel request, the shared entry is `keel`. The table gives the next skill after that entry. Where the entry itself answers the question, the answer is `keel`. For an unrelated project, no Keel skill applies.

| Request | Expected selection |
| --- | --- |
| 1 | `keel-review` |
| 2 | `keel-build-feature` |
| 3 | `keel-change-presentation` |
| 4 | `keel-maintain` |
| 5 | `keel-storage` |
| 6 | `keel-routing` |
| 7 | `keel-forms` |
| 8 | `keel-store-tests` |
| 9 | `keel-styling` |
| 10 | `keel-events` |
| 11 | `keel-tables` |
| 12 | `none` |
| 13 | `keel-auth` |
| 14 | `keel-verify` |
| 15 | `keel-reproduce` |
| 16 | `keel-propose-convention` |
| 17 | `none` |
| 18 | `keel-fix-bug` |
| 19 | `keel-start-app` |
| 20 | `keel-refactor` |
| 21 | `keel-backend-state` |
| 22 | `keel-framework-change` |
| 23 | `keel-endpoints` |
| 24 | `keel-requirements` |
| 25 | `keel-components` |
| 26 | `keel-fix-performance` |
| 27 | `keel-add-tests` |
| 28 | `keel` |
| 29 | `keel-plan-slice` |
| 30 | `keel-contracts` |
| 31 | `keel-modules` |
| 32 | `keel-state` |
| 33 | `keel-errors` |
| 34 | `keel-live` |
| 35 | `keel-mcp` |
| 36 | `keel-ds-use` |
| 37 | `keel-ds-contribute` |
| 38 | `keel-ds-state-machines` |

Requests 5 and 29 describe the same last-seat race. In 5 the team has settled ownership and needs a write that enforces it. In 29 choosing the owner and specifying the promised result are still the work. Requests 15 and 18 distinguish a handover with a repeatable failure from a completed repair. Requests 8 and 14 distinguish controlled client responses from observing two users of the running product.

For the root skill, also ask why an agent should open it first, where to find the instructions that match the project’s revision and how to find the application root when starting in the Worker workspace.
