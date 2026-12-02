---
name: keel-ds-contribute
description: "Change the shared @keel/ds package in the Keel repository. Use for a reusable control, composition, theme pack, public styling hook or change to a component contract. Covers package exports, catalogue examples, browser evidence and the audit that travels with the change."
---

# Contribute to the Keel design system

Read `../keel/SKILL.md` and follow the package-release workflow in `../keel-framework-change/SKILL.md`. Start with a consumer that needs the change. Record the observable contract, including what happens if a parent rejects a proposal, a native form resets, or an operation finishes after the control disappears, where applicable.

| What the consumer needs | Where the change belongs in packages/ds/src |
| --- | --- |
| Native HTML can deliver the behaviour | Add semantic markup and CSS in css/. Check it with scripting disabled where the contract permits. |
| A React spelling for markup and props | Use presentation/. Keep native control identity, labels and form semantics. It can forward requests. |
| Keyboard navigation, focus choreography or a pending local effect | Use react/. Assess local memory with `../keel-ds-state-machines/SKILL.md`. |
| A reusable combination of existing controls | Use composites/. Delegate each behaviour to its owner. Domain filters, endpoint calls and business eligibility stay with the consuming module. |
| A shared visual theme | Add a separately exported file in css/themes/. Scope it to the named document. Follow `../keel-styling/themes.md` for nested boundaries and first paint. |

Add the individual entry in `keel:packages/ds/package.json`. Keep internal dependencies pointing towards the lower layer and import a definition directly. The layer check rejects re-export barrels and presentation imports of interactive implementations. Put native styling in the native CSS graph and interactive-only styling in the full stylesheet as applicable. Preserve notices for borrowed material and host fonts in the consumer.

Add a reachable catalogue example and check the same change in a real consuming surface when it affects one. A component spec can dispatch competing events precisely. A browser workflow can observe focus, keyboard operation, FormData, stale effects and layout. Choose the evidence that sees the promise. Test the applicable schemes, density, narrow viewport and accessibility features. For packaging changes build both entries and check the output graph for an unintended theme or chart dependency.

Review the decision register and every changed source before recording the new fingerprint. Run the root layer and state-machine checks. Run component and browser tests through the catalogue workspace plus Keel's clean repository check. Keep the export, docs, example, tests and affected skills in the same revision. See `../keel-ds-use/SKILL.md` for the consumer contract. Record any remaining coverage gap against the specific interaction.
