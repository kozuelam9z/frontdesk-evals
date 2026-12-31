import type { Review } from "./review";
import { compareFive, type NewEvidence } from "./c1/evidence";
import first from "./first-round.en.json";
import second from "./c1/after.json";
import additional from "./c1/five.json";

type Run = Review["runs"][number];
export type Episode = {
  run: Run;
  model: string;
  version: string;
  source: string;
  reused: boolean;
};

// Both reports must agree on which original runs the three-version comparison reuses.
export function modelBatches() {
  const baseline = first as unknown as Review;
  const followup = second as unknown as Review;
  const study = compareFive(baseline, followup, additional as unknown as NewEvidence);
  const original: Episode[] = baseline.runs.map((run) => ({
    run, model: baseline.summary.rows.find((s) => s.provider === run.provider)!.model,
    version: "v1", source: "live/first-round.en.json", reused: false,
  }));
  const comparison = study.flatMap((g) => g.stages.flatMap(({ version, runs }) =>
    runs.map((run) => {
      const inBatch = (b: Review) => b.runs.some((other) =>
        other.provider === run.provider && other.caseId === run.caseId &&
        other.repeat === run.repeat && other.started === run.started);
      const reused = version === "v1" && inBatch(baseline);
      const source = reused ? "live/first-round.en.json" :
        version === "v2" && inBatch(followup) ? "live/c1/after.json" : "live/c1/five.json";
      return { run, model: g.model, version, source, reused };
    })
  ));
  const shared = comparison.filter((e) => e.reused).length;
  const uniqueModelRuns = new Set([...original, ...comparison].map(({ run, version }) =>
    [version, run.provider, run.caseId, run.repeat].join("/"))).size;
  if (uniqueModelRuns + shared !== original.length + comparison.length)
    throw Error("Conflicting model episode IDs across batches");
  return { original, comparison, shared, uniqueModelRuns };
}
