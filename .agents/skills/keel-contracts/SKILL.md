---
name: keel-contracts
description: "Read this before defining or changing data that crosses a boundary in a Keel feature. Use it when the client and Worker must agree on a request or result, a socket message, a published event or an MCP tool’s arguments and output. It shows you where the shared Zod schemas belong, how both ends use the same definition, which fields can safely leave the server and how to check both ends against the same examples. Start here when the question is what the parties exchange. Open the relevant transport skill when you are ready to send or receive it."
---

# Define the slice contract

Read `../keel/SKILL.md` for the application’s pinned conventions.

1. From the PRD list actor, resource, identity, public fields, write preconditions, intent, resulting facts and expected refusals. Name which system may assert each field.
2. Follow `contract-layout.md`. Define the feature’s shared values and operations, then the transport bindings it needs. Infer public TS types from Zod. Keep identity derived from credentials, storage rows and UI view models in their own runtimes.
3. See [`examples/README.md`](examples/README.md) for complete API, socket, event and MCP files. Different transports may offer different operations. Where two offer the same write, construct the same input and use the same domain outcome.
4. Parse at ingress and validate the representation the producer actually emits. Reject malformed or unsupported messages before dispatch. Consumers independently parse what they receive. A public event is a server-side projection and may cross multiple transports unchanged.
5. For each boundary, construct one valid request or message and one malformed example. Change the producer, consumer, generated documents and fixtures together. Check that the actual encoded output parses and that invalid input cannot reach the operation.
6. Trace an accepted and a refused value through the real producer and consumer with `../keel-verify/SKILL.md`. Inspect generated OpenAPI, MCP discovery or actual socket frames as appropriate. Reject duplicated client schemas, private fields in public records and imports from either runtime into contracts.
