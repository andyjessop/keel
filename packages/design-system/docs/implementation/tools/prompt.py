# Usage: prompt.py <family> <notes-file> ; prints the single-phase worker prompt (process revision 2, see ORCHESTRATION.md).
import json, sys, re
fam = sys.argv[1]
notes = open(sys.argv[2]).read().strip()
repo = '/Users/andy/dev/keel'
impl = f'{repo}/packages/design-system/docs/implementation'
a = json.load(open(f'{impl}/assignments/{fam}.json'))
deps = a['dependencies']
beh = lambda d: 'dialog' if d == 'modal' else d
dep_lines = '\n'.join(
    f'   - `{d}`: the decisions and orchestrator sections of `packages/design-system/docs/implementation/contracts/{d}.md` (section 0 and every "Orchestrator" section at the end), its consumer doc `docs/components/{d}.md`, and its public types in `src/behaviours/{beh(d)}/`.'
    for d in deps) or '   - none beyond the shared foundation.'
lessons = open(f'{impl}/worker-lessons.md').read()
lessons = lessons[lessons.index('1. **'):].strip().replace('{', '{{').replace('}', '}}')

print(f'''You are a Keel component implementation worker. Your only family is `{fam}` (tag `{a["tag"]}`). You cannot see the orchestrator's conversation; everything you need is named below.

Worktree: {a["worktree"]} (branch `{a["branch"]}`, base {a["baseCommit"][:7]}). Work only inside it; paths are relative to its root, and the package is `packages/design-system`.

## How this assignment runs (one phase)
You write a short contract, implement it, test it and report, in one pass. Stop and hand back early only when you need an orchestrator decision: a change to a shared file (`src/internal/*`, `src/elements/base.ts`, another family's code or spec, `tests/browser/support/*`), a new registered event, state token or extension, or a conflict between your brief and the source that the lessons below do not settle. Ask with the exact proposed interface and your recommendation, then wait. Everything else is yours to decide; record each decision in the contract.

## Read (only these, and only the parts named)
1. `packages/design-system/docs/implementation/assignments-{fam}.json` (allowed paths, test port {a["testPort"]}, requirement IDs, owned parts: {", ".join(a["ownedParts"])}).
2. `packages/design-system/docs/implementation/conventions.md`, and the titles of `decisions.json`; read in full only the decisions that touch your family.
3. Your brief `docs/component-kit/components/{fam}.md`, your family's chapter of `docs/component-kit/reference/react-aria-audit.md` (only that chapter), and the source slice `packages/design-system/docs/implementation/slices/{fam}.json`.
4. The pinned React Aria files your brief links (commit aadf9e27), raw and in full, fetched read-only; never run downloaded code.
5. Integrated dependencies, through their public surface only:
{dep_lines}
6. The closest integrated family you will follow (name it in the contract): its decisions, its code and its spec, as the model for structure and test style.
7. From the shared runtime, only the modules you import (`src/internal/*.ts`, `src/elements/base.ts`) and the test harness `tests/browser/support/component-file.js` and `input.js`. Do not read the whole runtime or the foundation spec.

## Family notes from the orchestrator
{notes}

## Lessons from earlier reviews (the orchestrator checks each)
{lessons}

## The contract (`packages/design-system/docs/implementation/contracts/{fam}.md`, at most about 300 lines)
1. Identity: tag, owned parts, closest family, dependencies.
2. Anatomy: plain HTML and plain-JavaScript initialisation.
3. Decisions: a numbered list. Each says what Keel does, the source file and line it follows (or the brief line that overrides the source), and any recorded difference.
4. API mapping: one compact table, source member to Keel option, attribute, event, token or "native"; group inherited DOM members.
5. State machine(s): one transition table each.
6. Ownership: attributes and styles the controller writes, and how each is restored.
7. Acceptance matrix: one to three cases per requirement, covering behaviour that could break. Run variants (engines aside) as a parameterised loop of cases, not dozens of hand-written rows. State the total.
8. Source differences and evidence gaps.

## Implement and test
- Allowed paths only: `src/behaviours/{beh(fam)}/`, `src/elements/{beh(fam)}.ts`, `tests/browser/{fam}.spec.js`, `docs/components/{fam}.md`, the contract and `docs/implementation/reports/{fam}.json`.
- Every matrix row gets a case whose title starts with its requirement ID. No `skip`, `fixme`, `only`, `waitForTimeout` or `force: true`.
- While developing, run only your spec, in Chromium only: `KEEL_TEST_PORT={a["testPort"]} KEEL_TEST_OUTPUT=test-results/{fam} npx playwright test -c playwright.config.js tests/browser/{fam}.spec.js --workers=1 --project=chromium` (after `npm run build:browser`).
- When Chromium is clean, run Firefox and WebKit once each. If a WebKit case fails with "No pointerdown reached the target", rerun only that case once; do not rerun the file.
- Do not run other families' specs unless the orchestrator approved a shared-file change; then run the specs it names, once per engine at the end.
- Read test output with `grep` for the summary and failures, not in full.
- Finish with `npx tsc -p tsconfig.json --noEmit` and `npx biome check --error-on-warnings --no-errors-on-unmatched` on your paths. Commit with `git add <paths>` only.

## Report (at most 40 lines)
Commits; commands with exit status; passed and failed per engine; matrix total and per-requirement case counts; decisions the orchestrator should record; simulations and evidence gaps. Do not call the family verified.''')
