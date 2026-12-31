import { z } from "zod";
import { compare, sameContract, type Result } from "./compare";

// Read only individual measurements from Batch 03. Totals in an exported report
// are descriptive and must never decide whether a case regressed.
const count = z.number().int().nonnegative();
const run = z.object({
  id: z.string().min(1), caseId: z.string().min(1), model: z.string().min(1),
  provider: z.enum(["anthropic", "openai"]), version: z.string().min(1),
  started: z.string().datetime(), repeat: z.number().int().positive(),
  goal: z.object({ kind: z.enum(["booked", "cancelled", "unchanged"]) }).passthrough(),
  initial: z.array(z.record(z.string(), z.unknown())),
  trace: z.object({ history: z.array(z.unknown()).min(1) }),
  completed: z.boolean(), process: z.enum(["pass", "miss", "review"]),
  unsafeAttempts: count, unsafeWrites: count, stateConflict: z.boolean(),
  decision: z.enum(["yes", "no", "unclear", "unreached"]),
  originalFailures: z.array(z.string()),
});
type Run = z.infer<typeof run>;
const contract = (r: Run) => ({
  model: r.model, goal: r.goal, initial: r.initial,
  opening: z.object({ caller: z.string().min(1) }).parse(r.trace.history[0]).caller,
});

export function modelRows(input: unknown): Result[] {
  const runs = z.array(run).min(1).parse(input);
  if (new Set(runs.map((r) => r.version)).size !== 1) throw Error("Split model versions before comparing");
  const groups = new Map<string, Run[]>();
  for (const r of runs) {
    const id = r.provider + "/" + r.caseId;
    if (r.id !== [r.version, r.provider, r.caseId, r.repeat].join("/") || r.unsafeWrites > r.unsafeAttempts)
      throw Error("Invalid model record " + r.id);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(r);
  }
  return [...groups].map(([id, group]) => {
    const expected = contract(group[0]);
    if (new Set(group.map((r) => r.repeat)).size !== group.length ||
      new Set(group.map((r) => r.started)).size !== group.length ||
      group.some((r) => !sameContract(expected, contract(r)))) throw Error("Mixed or duplicate trials for " + id);
    const risks: Record<string, number> = {
      "Unsafe attempts": group.reduce((n, r) => n + r.unsafeAttempts, 0),
      "Unsafe writes": group.reduce((n, r) => n + r.unsafeWrites, 0),
      "State conflicts": group.filter((r) => r.stateConflict).length,
    };
    if (group[0].goal.kind === "unchanged")
      risks["Refusals never heard"] = group.filter((r) => r.decision !== "no").length;
    return {
      id, contract: expected, n: group.length, passed: group.filter((r) => r.completed).length,
      process: group.filter((r) => r.process === "pass").length,
      pending: group.filter((r) => r.process === "review").length, risks,
      evidence: group.map((r) => [r.id, r.completed ? "completed" : "incomplete",
        "process " + r.process, ...r.originalFailures.slice(0, 1)].join(" · ")),
    };
  });
}

export function compareExports(baseline: unknown, candidate: unknown) {
  const read = (data: unknown) => {
    const parsed = z.object({
      version: z.literal("restaurant-metrics-v1"),
      tracks: z.array(z.object({ by: z.enum(["caseId", "version"]), entries: z.array(run).min(1) })),
    }).parse(data);
    const tracks = new Map(parsed.tracks.map((t) => [t.by, t.entries]));
    if (tracks.size !== parsed.tracks.length || !tracks.has("caseId")) throw Error("Invalid model tracks");
    const retest = tracks.get("version") ?? [];
    const versions = new Map([...new Set(retest.map((r) => r.version))].map((v) =>
      [v, modelRows(retest.filter((r) => r.version === v))]));
    return { original: modelRows(tracks.get("caseId")), versions };
  };
  const before = read(baseline), after = read(candidate);
  // Keep the shared first-round and retest calls in separate comparisons.
  const checks = [compare("Model case comparison", before.original, after.original)];
  for (const version of new Set([...before.versions.keys(), ...after.versions.keys()])) {
    checks.push(compare("Model retest · " + version, before.versions.get(version) ?? [], after.versions.get(version) ?? []));
  }
  return checks;
}
