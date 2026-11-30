# Implementation kit validation

Validated on 29 November 2026. These checks concern the instruction kit and its reference browser harness. No Keel component implementation is included or certified by this validation.

## Contract inventory

The kit contains all 55 audited component families and 746 uniquely numbered acceptance requirements: 365 across the 27 action/form/date/colour families and 381 across the 28 collection/navigation/overlay/specialist families. Each family has one assigned JavaScript browser spec filename. A numbered requirement may expand into several named parameterised cases during contract compilation.

The family dependency graph was checked for missing dependencies and cycles. Named part ownership is unique. Source-symbol seeds resolve in the pinned modern API catalogue. Family source links were checked against the pinned Adobe source where applicable.

The common rules, family briefs and browser contract were reviewed for consistency. The review corrected native overlay request/observation sequencing, request-versus-commit wording, default/ownership distinctions and specific source semantics. No source behaviour is considered implemented merely because it is described in a contract.

The machine-readable integrity check is:

```sh
node tools/validate-kit.mjs
```

It checks the family count, dependency graph, brief hashes, unique requirement IDs and spec names, part ownership, source seeds, Markdown fences, relative file links and declared/inherited field preservation in a sample API slice.

## Executed harness evidence

The reference harness was executed with Node 24.22.3, Playwright 1.65.1 and an available Chromium 158.0.8127.0 executable. Seven positive infrastructure cases passed with one worker and zero retries in 3.4 seconds:

1. The page remains the same across cases in a successful file attempt.
2. Replaced fixture markup starts with fresh component state.
3. Structured properties are present before the first connection.
4. A timer remains inactive at 49 ms and fires at 50 ms.
5. Disconnection cancels the old timer before a replacement mounts.
6. Repeated mounting does not accumulate the probe's event listener.
7. Fixture-authored CSS is rejected.

A separate temporary negative probe deliberately failed. Its trace was retained; Playwright replaced the worker; the next independent case ran and passed with a fresh document marker. The negative probe exited with status 1 as expected and is not included as a failing test in the deliverable.

Scripted files must supply an asserting read-only resource probe. The harness cannot certify arbitrary resource cleanup without that integration and the required observable stale-work cases. The demonstrator is deliberately separate from actual Keel components.

See [testing/verification.json](testing/verification.json) for the structured evidence and [testing/README.md](testing/README.md) for reproduction commands.

## Not executed

Firefox, WebKit, actual Keel component behaviours, manual assistive technology and physical-device scenarios were not executed while preparing this kit. The implementation prompt requires the three-browser component gate and records other evidence categories separately.

The positive harness result is evidence that the proposed page-reuse arrangement works. It is not a prediction of the complete suite's runtime, a proof of literal exhaustive input coverage, or a React Aria parity result.
