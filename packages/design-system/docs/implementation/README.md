# Component implementation ledgers

This directory records the implementation of Keel's framework-independent component system against the kit in `docs/component-kit` (React Aria audit pinned to Adobe commit `aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2`).

| File | Purpose |
| --- | --- |
| `conventions.md` | Repository-specific decisions every family contract builds on |
| `path-map.json` | Concrete paths, tags, commands and test ports |
| `status.json` | Dispatch lifecycle of each family |
| `contracts/<family>.md` | Frozen family contracts (hash recorded in `status.json`) |
| `reports/<family>.json` | Worker reports |
| `requirements.json` | Requirement IDs, cases and results |
| `decisions.json` | Policies, findings and source differences, with authority |
| `source-mapping.json` | Final source-member dispositions |
| `verification.json` | Executed test runs on the integration tree |
