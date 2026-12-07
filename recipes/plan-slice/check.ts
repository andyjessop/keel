import assert from "node:assert/strict";
import { decide } from "./decide.ts";

const yes = { verdict: "satisfies", reason: "One SQLite commit controls the complete seat claim." };
const crossOwner = { verdict: "violates", reason: "Two independent objects cannot commit their seats atomically." };
const unknown = { verdict: "unknown", reason: "Measure tail latency at the busiest live auction." };
const d1 = { architecture: "worker-d1", boundariesPerWrite: 1, derivedCopies: 0, maintenanceOrder: 0, checks: { claim: yes } };
const object = { architecture: "keyed-object", boundariesPerWrite: 1, derivedCopies: 1, maintenanceOrder: 1, checks: { claim: yes } };
const base = { journey: "Claim a place", hardRequirements: ["claim"], candidates: [object, d1] };
assert.equal(decide(base).choice, "worker-d1");
assert.equal(decide({ ...base, journey: "Claim a place on a green page" }).choice, "worker-d1");
assert.equal(decide({ ...base, preferenceOrder: ["keyed-object"] }).choice, "keyed-object");
assert.equal(decide({ ...base, preferenceOrder: ["keyed-object"], candidates: [d1, { ...object, checks: { claim: crossOwner } }] }).choice, "worker-d1");
assert.equal(decide({ ...base, candidates: [{ ...d1, checks: { claim: unknown } }, object] }).state, "resolve");
assert.equal(decide({ ...base, candidates: [{ ...object, checks: { claim: crossOwner } }] }).state, "requirements-conflict");
assert.equal(decide({ ...base, candidates: [d1, { ...d1, architecture: "keyed-object" }] }).state, "equivalent");
assert.throws(() => decide({ ...base, candidates: [{ ...d1, checks: {} }] }));
console.log("Passed candidate selection, decision-changing pairs, tie, unknown and conflict checks.");
