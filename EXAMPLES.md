# Examples

This repository is a set of working examples to copy from. Find what you need in the table, open that one section, and copy those files into your own app. The code you copy is yours from then on.

## What is here

**[The starter](apps/starter/EXAMPLE.md)** is a new application with no features: a Redux web client, a Cloudflare Worker with D1, and shared Zod contracts. `scripts/new-app.mjs` turns it into your app, with its own copies of the Keel packages, and can add sign-in.

**[Notes](apps/notes/EXAMPLE.md)** is a complete application built on the same shape: accounts, notes in shared notebooks, live updates, background events, file uploads, access tokens, an MCP endpoint and a command line that signs in through the browser. Most capabilities are copied from here.

**[The design-system catalogue](apps/ds-catalogue/EXAMPLE.md)** shows every `@keel/ds` control, and a service-desk screen that uses them together.

**[The packages](packages/EXAMPLE.md)** are the `@keel/*` libraries: router, forms, design system, live updates, test harness and the rest.

**[Recipes](recipes/EXAMPLE.md)** are small, self-checking pieces for shapes the apps don't show.

## Find a capability

The last column names the skill in the Skillfiles library that explains the method and the rules. Load it from `skill://global/<name>/SKILL.md`.

| Capability | Example | Section | Skill |
| --- | --- | --- | --- |
| Start a new app | starter | [A new application](apps/starter/EXAMPLE.md#a-new-application) | `keel-start-app` |
| Web client | starter | [Web client](apps/starter/EXAMPLE.md#web-client) | `keel-modules`, `keel-state` |
| Service with no web client | starter | [An app with no web client](apps/starter/EXAMPLE.md#an-app-with-no-web-client) | `keel-start-app` |
| Worker, errors and OpenAPI | starter | [Worker and HTTP foundation](apps/starter/EXAMPLE.md#worker-and-http-foundation) | `keel-errors`, `keel-endpoints` |
| Shared contracts | starter | [Shared contracts](apps/starter/EXAMPLE.md#shared-contracts) | `keel-contracts` |
| Accounts and sign-in | notes | [Accounts and sign-in](apps/notes/EXAMPLE.md#accounts-and-sign-in) | `keel-auth` |
| HTTP API | notes | [HTTP API](apps/notes/EXAMPLE.md#http-api) | `keel-endpoints` |
| Safe retries and concurrent edits | notes | [Writes that can be retried](apps/notes/EXAMPLE.md#writes-that-can-be-retried) | `keel-storage` |
| URLs and page requirements | notes | [Pages and what they need](apps/notes/EXAMPLE.md#pages-and-what-they-need) | `keel-routing`, `keel-requirements` |
| Forms | notes | [Forms](apps/notes/EXAMPLE.md#forms) | `keel-forms` |
| Sharing and permissions | notes | [Sharing a resource](apps/notes/EXAMPLE.md#sharing-a-resource) | `keel-auth` |
| Live updates | notes | [Live updates](apps/notes/EXAMPLE.md#live-updates) | `keel-live` |
| Background events and queues | notes | [Background events](apps/notes/EXAMPLE.md#background-events) | `keel-events` |
| File uploads | notes | [File uploads](apps/notes/EXAMPLE.md#file-uploads) | `keel-storage` |
| Tokens for programs | notes | [Access tokens](apps/notes/EXAMPLE.md#access-tokens) | `keel-auth` |
| MCP server | notes | [MCP server](apps/notes/EXAMPLE.md#mcp-server) | `keel-mcp` |
| Command line with device sign-in | notes | [CLI and device sign-in](apps/notes/EXAMPLE.md#cli-and-device-sign-in) | `keel-cli`, `keel-auth` |
| Tests | notes | [Tests](apps/notes/EXAMPLE.md#tests) | `keel-add-tests`, `keel-store-tests` |
| UI controls | catalogue | [Controls and form fields](apps/ds-catalogue/EXAMPLE.md#controls-and-form-fields) | `keel-ds-use`, `keel-components` |
| Layout and overlays | catalogue | [Layout, navigation and overlays](apps/ds-catalogue/EXAMPLE.md#layout-navigation-and-overlays) | `keel-ds-use` |
| Tables and charts | catalogue | [Tables, reports and charts](apps/ds-catalogue/EXAMPLE.md#tables-reports-and-charts) | `keel-tables` |
| Larger compositions | catalogue | [Compositions](apps/ds-catalogue/EXAMPLE.md#compositions) | `keel-ds-use` |
| Interactions with competing events | catalogue | [A whole screen with loading, failure and retry](apps/ds-catalogue/EXAMPLE.md#a-whole-screen-with-loading-failure-and-retry) | `keel-ds-state-machines` |
| Styling and themes | catalogue | [Themes](apps/ds-catalogue/EXAMPLE.md#themes) | `keel-styling` |
| Timed or multi-step server lifecycle | recipes | [A lifecycle the server owns](recipes/EXAMPLE.md#a-lifecycle-the-server-owns) | `keel-backend-state` |
| Socket, event and tool contracts | recipes | [Contracts for several transports](recipes/EXAMPLE.md#contracts-for-several-transports) | `keel-contracts` |
| Live protocol without the package | recipes | [The live wire format on its own](recipes/EXAMPLE.md#the-live-wire-format-on-its-own) | `keel-live` |
| Choosing where data lives | recipes | [Choosing a storage design](recipes/EXAMPLE.md#choosing-a-storage-design) | `keel-plan-slice` |
| One library on its own | packages | [The Keel packages](packages/EXAMPLE.md) | `keel` |
