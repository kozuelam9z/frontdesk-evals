import { report as metrics, type Entry } from "../metrics/report";
import { versionNames } from "../live/c1/change";

// Every combination uses distinct recorded runs of one case. Keep the counts
// alongside the proportions so an overlapping subset never looks like a new call.
function choose(n: number, k: number) {
  if (k > n) return 0;
  let count = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) {
    const product = count * (n - i + 1);
    if (!Number.isSafeInteger(product)) throw Error("Combination count exceeds integer precision");
    count = product / i;
  }
  return count;
}

export function score(n: number, passed: number, k: number) {
  if (![n, passed, k].every(Number.isSafeInteger) || passed < 0 || passed > n || k < 1 || k > n)
    throw Error("Expected 0 ≤ passed ≤ n and 1 ≤ k ≤ n");
  const subsets = choose(n, k);
  const any = subsets - choose(n - passed, k);
  const all = choose(passed, k);
  return { k, subsets, any, all, passAtK: any / subsets, passHatK: all / subsets };
}

function curve(n: number, passed: number) {
  return Array.from({ length: n }, (_, i) => score(n, passed, i + 1));
}

export function evaluateCase(entries: Entry[], n: number) {
  const ordered = [...entries].sort((a, b) => a.started.localeCompare(b.started));
  const first = ordered[0];
  if (!first || ordered.length !== n || new Set(ordered.map((r) => r.id)).size !== n ||
    new Set(ordered.map((r) => r.repeat)).size !== n ||
    new Set(ordered.map((r) => r.started)).size !== n)
    throw Error("Incomplete or duplicated repeats");
  for (const r of ordered) {
    if (r.provider !== first.provider || r.model !== first.model || r.version !== first.version ||
      r.caseId !== first.caseId || !Number.isFinite(Date.parse(r.started)) ||
      !Number.isInteger(r.repeat) || r.repeat < 1 || r.repeat > n ||
      JSON.stringify(r.trace.history[0]) !== JSON.stringify(first.trace.history[0]))
      throw Error("Mismatched trial " + r.id);
  }
  const runs = ordered.map((r) => ({
    id: r.id, repeat: r.repeat, started: r.started, source: r.source, reused: r.reused,
    task: r.completed, process: r.process, automatic: r.automatic, reviewed: r.reviewed,
    failure: r.originalFailures[0] ?? null, blocked: r.blocked, decision: r.decision,
    firstAction: r.trace.history[1], closingLine: r.close?.message ?? null,
  }));
  const pending = runs.filter((r) => r.process === "review").length;
  return {
    caseId: first.caseId, runs, pending,
    task: curve(n, runs.filter((r) => r.task).length),
    process: pending ? null : curve(n, runs.filter((r) => r.process === "pass").length),
  };
}
type TrialGroup = ReturnType<typeof evaluateCase>;

// Average per-case results. Pooling successes first would mix different requests.
function average(curves: ReturnType<typeof curve>[]) {
  return curves[0].map(({ k }, i) => ({
    k,
    passAtK: curves.reduce((sum, c) => sum + c[i].passAtK, 0) / curves.length,
    passHatK: curves.reduce((sum, c) => sum + c[i].passHatK, 0) / curves.length,
  }));
}

export function experiment(title: string, entries: Entry[], ids: string[], versions: readonly string[], n: number) {
  const providers = ["openai", "anthropic"] as const;
  if (entries.length !== n * ids.length * versions.length * providers.length ||
    new Set(entries.map((e) => e.id)).size !== entries.length)
    throw Error("Unexpected experiment size or duplicate run");
  const groups = versions.flatMap((version) => providers.map((provider) => {
    const rows = entries.filter((r) => r.provider === provider && r.version === version);
    const cases = ids.map((id) => evaluateCase(rows.filter((r) => r.caseId === id), n));
    if (new Set(rows.map((r) => r.model)).size !== 1) throw Error("Mixed model versions");
    const pending = cases.reduce((sum, c) => sum + c.pending, 0);
    return {
      version, provider, model: rows[0].model, cases, pending,
      task: average(cases.map((c) => c.task)),
      process: pending ? null : average(cases.map((c) => c.process!)),
    };
  }));
  return { title, n, groups };
}

export function report() {
  const { shared, uniqueModelRuns, tracks: [initial, c1] } = metrics();
  return {
    version: "restaurant-reliability-v1", shared, uniqueModelRuns,
    scope: "Saved model text runs with simulated guests. The two experiments overlap. No new calls.",
    method: {
      passAtK: "Share of k-run subsets with at least one success.",
      passHatK: "Share of k-run subsets where every run succeeded.",
      groups: "Equal weight per case within one experiment, model and version. Subsets overlap.",
      task: "Structured task completion from the metrics report. Free-form closing text is separate.",
      process: "Original strict grade after recorded review. Pending reviews withhold process estimates.",
    },
    tracks: [
      experiment(initial.title, initial.entries, ["B1", "B2", "C1", "C2", "C3"], ["v1"], 3),
      experiment(c1.title, c1.entries, ["C1"], versionNames, 5),
    ],
  };
}
export type Track = ReturnType<typeof experiment>;
export type Criterion = "task" | "process";
export type Run = TrialGroup["runs"][number];
