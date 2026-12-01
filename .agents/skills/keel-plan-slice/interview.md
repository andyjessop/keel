# Interview and storage decision procedure

Suppose you say, “I want a shared notebook for a small team.” The startup skill reads the framework conventions before interviewing the user. It should spend the interview on the decisions that change what it builds.

| Ask the user | What the answer changes |
| --- | --- |
| What is the first useful thing someone can finish? | Picks the first screen, operation, stored result and acceptance example. |
| Who may do it, and what belongs to whom? | Establishes the identity, ownership and permission checks for that operation. |
| If two people act at the same time, what would count as losing someone's work? What should happen if one retries? | Identifies which writes must commit together and whether to reject stale edits, merge them or accept the latest. |
| What must the writer see immediately? What must somebody else see, and how soon? | Determines whether an ordinary read is enough, whether a copy may lag and whether a live connection buys anything. |
| What is the busiest single notebook likely to look like? What do people need to find across notebooks? | Reveals the natural object key, likely contention and queries that would otherwise visit every object. |
| Do files, an external client, a background operation or a real identity provider matter to this first journey? | Identifies the additional capabilities and tells us which dependencies a meaningful test must exercise. |

Ask the opening question, propose reasonable defaults, and follow up only where an answer would change the first slice. “The other person must see the edit before they respond” is a useful answer. The agent can turn that into a technical recommendation without asking the user to choose a database.

Use your existing `align` flow to record the agreed behaviour and acceptance examples in its overview and PRD. For this stack I would add, for each material operation, who may perform it, where its authoritative state lives, what a retry does and how an agent can observe the result. The implementation consumes the agreed record. It should never need to conduct the same interview again. A generated app keeps a short map of its actual modules, data owners and product entry points for future work.

### Guide the conversation with a Wayfinder-style decision map

Matt Pocock’s Wayfinder begins with a destination, maps questions and their dependencies, and resolves a question through conversation, research, a prototype or a prerequisite task. The map can grow when an answer reveals a question worth pursuing. For the toolkit, keep a lightweight decision map in the existing alignment PRD and summarise the outcome in its overview. One entry records the question, what it depends on, who or what can settle it, the decision and supporting evidence. Small interviews can use a few lines of Markdown. More involved ones can resume from that same record in a later session. [Matt Pocock’s Wayfinder skill](https://github.com/mattpocock/skills/blob/main/skills/engineering/wayfinder/SKILL.md)

Use the data-systems checklist below to find missing decisions. At each turn pick an unblocked question that could change the first slice. Ask the user for a product judgement, inspect code or documentation for a fact, run a focused experiment for an empirical uncertainty, or show a rough interaction when the user needs to experience the difference. Record what the answer settles and revisit the entries that depend on it. If the user changes an earlier answer, reopen the dependent decisions and preserve unrelated evidence.

For a booking app, begin with the destination “a customer can confidently book the last seat”. Ask what the confirmation promises. If it means the seat is secured, exclusive ownership becomes a requirement. If the user also wants a temporary hold, ask when it expires and who may confirm it. Those answers give the agent a reason to model the hold lifecycle. Whether one checkout can cover multiple events is a separate decision affecting where the transaction lives. The agent can test competing requests after choosing a candidate owner. The interview is ready to hand off when the first journey has a data owner, a supported design, and an observable proof for every material guarantee. Future questions such as refunds can wait unless their answers would change that choice.

## How the startup skill narrows the architecture

The aim is the simplest supported design that can keep the first release’s promises under its expected workload. Martin Kleppmann and Chris Riccomini’s *Designing Data-Intensive Applications* supplies useful distinctions, including authoritative and derived data, correctness and timeliness, load distribution, and the cost of coordination. The procedure below is a proposed toolkit policy. The book does not prescribe a Cloudflare decision tree. [Publisher’s contents and description](https://www.oreilly.com/library/view/designing-data-intensive-applications/9781098119058/)

### 1. Turn the first journey into a workload

Start with “Walk me through the first thing a person must be able to finish. What does success on their screen promise has actually happened?” Use the brief and existing code to draft the answer. Name the entities, their identities, relationships, owners and lifetimes. Break the journey into commands and reads against that model. For booking a place these might be *see availability*, *claim a place*, *see my confirmation* and *see all my bookings*. Include any known launch requirement that would invalidate the first slice’s ownership model.

For each operation, fill the relevant parts of the following checklist. Ask one question at a time. The agent supplies a recommended answer and the consequence of choosing it. Record whether an answer is a product requirement, an estimate, a measurement or an unresolved question.

| Decision to record | Question that elicits it |
| --- | --- |
| Authority and isolation | Who can do this, who owns the data, and which system has the final say? Could a third party already own this fact? |
| Atomic change | What would be unacceptable if two callers acted at once or the process stopped halfway? Which specific records would then disagree? |
| Retry and side effects | The change succeeds but the reply gets lost. What should happen when the client tries again? Has an external system already been asked to do anything? |
| Read shape and freshness | Who reads which rows, by what key or across which owners? Immediately after a write, what may the author, another user and a public list each see? |
| Lifecycle | Which event has a different outcome depending on what already happened? Who owns that state and must it survive a restart? |
| Failure and recovery | If the writer, network or provider is unavailable, may we refuse, accept a pending request or promise completion? What accepted work may be lost, how quickly must service recover, and what can be rebuilt? |
| Workload and skew | On a busy launch day, how many operations arrive together, how many target the same key, how large are they, how many readers receive each update, and where are those people? Ask for ranges when figures are unknown. |
| Constraints and priorities | What access, residency, retention, latency, recovery or cost limits would rule a design out? If two solutions meet those limits, which trade-off matters most? |

“Mostly reads” is too little information to choose storage. Ten thousand cached reads of a public listing and ten thousand attempts to claim one remaining place put pressure on different parts of the system. Rough workload arithmetic is usually enough to expose the deciding uncertainty. For example, peak edits per second to the busiest notebook multiplied by subscribers to that notebook gives the approximate number of update deliveries per second if each edit is broadcast to everyone.

### 2. Locate the facts that must change together

For every unacceptable outcome, write one example with two callers or one interrupted request. Name the smallest set of facts whose update has to succeed or fail together. Then describe the single transaction, constraint or documented external guarantee that enforces it. Verify each important read can get its answer at the required freshness from that arrangement. Identify any saved copy that can be rebuilt from the authoritative record.

This often decides the architecture before the user estimates traffic. A rule spanning two events belongs within a boundary that can enforce it across both. Two independent event objects plus a later reconciliation leave a period where the rule can be false. That arrangement is viable only if the product explicitly permits that intermediate outcome.

### 3. Compare a small set of complete candidates

Keep the Keel client, Hono, Zod, Drizzle for SQL and the Worker fixed. Start with the simplest viable owner for this workload. Then construct the closest credible alternative. For **each** candidate describe the write, the read after that write, the retry after a lost response and any background hand-off. Compare complete paths, since moving a write to an object can make a cross-object read much harder.

| Evidence from the interview | Candidate or addition to evaluate |
| --- | --- |
| An existing service already owns the data, or the request is stateless | Worker only, calling the existing authority if needed. Add local durable state when there is something specific to remember. |
| Data needs relationships or queries across owners, and one database can enforce the rules at the expected load | Worker and D1. Consider a unique constraint, a conditional write or a transactional batch before introducing an object. |
| One document, room, account or event owns coordinated activity across requests, live connections or timers | Evaluate a SQLite-backed Durable Object keyed by that unit. Check its busiest instance and trace every important cross-object query. |
| Files are large or streamed | Evaluate R2 for the bytes. Assign ownership of metadata, authorisation and recovery from a partial upload. |
| The operation may finish after the request ends | For one retriable job evaluate a Queue and an idempotent consumer. For several durable steps, waits or external approvals evaluate Workflows. Specify when it is safe to acknowledge acceptance. |
| A required read is too slow or expensive from the authority | First check its query and index. Add a replica, cache or derived view only when its freshness and failure behaviour satisfy that particular read. |

These are candidate-generation rules. A WebSocket requirement, for example, can justify an object that manages connections while D1 continues to own transactions spanning several rooms. Every additional service must account for the new failure boundary it introduces. [Cloudflare storage selection](https://developers.cloudflare.com/workers/platform/storage-options/) · [D1 transactions](https://developers.cloudflare.com/d1/worker-api/d1-database/) · [Durable Object design](https://developers.cloudflare.com/durable-objects/best-practices/architecture-guidance/) · [Queue delivery](https://developers.cloudflare.com/queues/reference/delivery-guarantees/) · [Workflows](https://developers.cloudflare.com/workflows/)

### 4. Eliminate, ask, measure or choose

For each candidate and each hard requirement, record **satisfies**, **violates** or **unknown**, with a one-sentence reason. A single violation eliminates that candidate as described. An unknown remains visible. A high score for cost or simplicity can never compensate for selling a seat twice.

- If an unknown concerns product behaviour, ask the cheapest question whose answers would change the recommendation. Resolve irreversible choices and correctness guarantees first. If both answers lead to the same starting design, move on.
- If an unknown concerns platform behaviour, check current primary documentation and the deployed compatibility settings. If it concerns throughput, tail latency or cost, define the smallest representative experiment, its workload and a pass condition before running it. Use a deployed test when geography or platform behaviour matters. A local run can establish functional correctness.
- If several candidates satisfy the requirements, apply the user’s stated priorities first. The toolkit’s proposed default tie-break is fewer transactional boundaries crossed by a write, then fewer independently maintained copies of the same data, then lower implementation and operating effort. Record the nearest alternative and the answer that would make it preferable.
- If every candidate fails, show the smallest conflicting set of requirements and ask which product guarantee or platform restriction may change. For example, two disconnected devices cannot each promise the last unallocated seat while guaranteeing no overselling. A pending request or capacity allocated to each device in advance changes what the product can promise.

Stop when the chosen candidate covers the hard requirements, the remaining uncertainties cannot materially change the choice within the agreed launch assumptions, and each important guarantee has an acceptance test. If a decisive measurement is outstanding, return a conditional recommendation with the experiment attached.

### 5. Hand a decision and a proof to the build skill

Write the result into the existing alignment record. Include the chosen owner and key, authoritative and derived data, read and write paths, public contracts, domain lifecycles, Drizzle schema ownership and required bindings, the reason the runner-up lost, the tests to run, and measurable triggers for revisiting the choice. A trigger might be “the busiest event exceeds the agreed claim-latency target during the launch burst”. Avoid inventing universal request-rate thresholds.

Implement the mechanical part as a small, pure evaluator of Zod-validated interview answers. Let the agent translate ordinary language, show its interpretation and ask the follow-up. For a fixed set of confirmed facts, rule version and toolkit revision, the evaluator should return the same candidates, reasons and unresolved constraints. The decision map uses those results to identify which questions are ready and how each can be settled. Keep example interviews as regression fixtures, including pairs where changing one answer must change the recommendation and pairs where an irrelevant answer must leave it alone. The pinned conventions identify the maintained implementation and example for each chosen capability.

### Worked interview: the last place

Suppose organisers publish small events. Attendees can browse slightly stale availability, but confirmation promises an exclusive place. The first release needs a user’s bookings across all events, ordinary peak load, and no live room or timed holds. For an assigned seat, one booking row in D1 with a uniqueness constraint on event and seat can protect the claim. The app addresses duplicate submissions by recording the caller’s operation key with the outcome. A constraint conflict from a competing claimant maps to “place taken”. A winner whose response was lost can recover their original confirmation. One database also serves the cross-event list. Start there. Prove it with two callers claiming the last seat, a lost-response retry and a read of the winner’s bookings.

Now ask whether a single checkout must claim seats at **two events together or neither**. With that answer, keeping both claims in one D1 transaction is a decisive advantage. Independent per-event objects cannot supply that commit on their own. Change a different answer instead: every event runs a live auction with ordered bids, connected spectators and its own countdown. A per-event object now has a concrete job. Compare its busiest event against the latency target and decide separately how current a cross-event listing must be. One changed product promise explains each change in the design.
