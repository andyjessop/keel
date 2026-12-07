import { z } from "zod";

export const architecture = z.enum(["external-owner", "worker-d1", "keyed-object"]);
export const verdict = z.enum(["satisfies", "violates", "unknown"]);
const assessment = z.strictObject({
  verdict, reason: z.string().min(1),
});
const candidate = z.strictObject({
  architecture,
  // This ordered tuple is meaningful only after correctness is established.
  boundariesPerWrite: z.int().nonnegative(),
  derivedCopies: z.int().nonnegative(),
  maintenanceOrder: z.int().nonnegative(),
  checks: z.record(z.string(), assessment),
});
export const interview = z.strictObject({
  journey: z.string().min(1),
  hardRequirements: z.array(z.string().min(1)).min(1),
  // These are candidates AFTER the interview's generation table, each tracing
  // a complete read/write/retry path, including any required companion service.
  candidates: z.array(candidate).min(1),
  // A product priority can distinguish otherwise correct candidates.
  preferenceOrder: z.array(architecture).default([]),
}).superRefine((input, ctx) => {
  const criteria = new Set(input.hardRequirements);
  const names = new Set(input.candidates.map(c => c.architecture));
  if (criteria.size !== input.hardRequirements.length || names.size !== input.candidates.length)
    ctx.addIssue({ code: "custom", message: "Duplicate criterion or architecture" });
  if (new Set(input.preferenceOrder).size !== input.preferenceOrder.length || input.preferenceOrder.some(name => !names.has(name)))
    ctx.addIssue({ code: "custom", message: "Preference must identify distinct evaluated candidates" });
  for (const c of input.candidates) {
    if (Object.keys(c.checks).length !== criteria.size || [...criteria].some(id => !Object.hasOwn(c.checks, id)))
      ctx.addIssue({ code: "custom", message: "Each candidate needs one check per hard requirement" });
  }
});
export function decide(raw: unknown) {
  const input = interview.parse(raw);
  const results = input.candidates.map(c => ({
    candidate: c,
    violations: input.hardRequirements.filter(id => c.checks[id].verdict === "violates"),
    unknowns: input.hardRequirements.filter(id => c.checks[id].verdict === "unknown"),
  }));
  const viable = results.filter(r => !r.violations.length);
  if (!viable.length) return { state: "requirements-conflict", results } as const;
  const rank = (c: z.infer<typeof candidate>) => {
    const preference = input.preferenceOrder.indexOf(c.architecture);
    return [preference < 0 ? input.preferenceOrder.length : preference,
      c.boundariesPerWrite, c.derivedCopies, c.maintenanceOrder];
  };
  const ranked = viable.toSorted((a, b) => {
    const left = rank(a.candidate);
    const right = rank(b.candidate);
    for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return left[i] - right[i];
    return 0;
  });
  const firstRank = rank(ranked[0].candidate);
  const leaders = ranked.filter(r => rank(r.candidate).every((n, i) => n === firstRank[i]));
  const unresolved = leaders.filter(r => r.unknowns.length);
  if (unresolved.length) return { state: "resolve", unresolved, results } as const;
  if (leaders.length > 1) return { state: "equivalent", choices: leaders, results } as const;
  return { state: "choose", choice: leaders[0].candidate.architecture, results } as const;
}
