import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { edition as baselineEdition, fresh, type Batch } from "./runner";
import { modelBatches } from "./archive";
import { c1Edition } from "./c1/change";
import { maxSteps } from "./protocol";
import { prepare, type Review } from "./review";
import { asCsv, compareC1 } from "./c1/evidence";
import first from "./first-round.en.json";
import second from "./c1/after.json";
const args = process.argv.slice(2);
const edition = args[0] === "--c1-v2" ? c1Edition : baselineEdition;
if (edition === c1Edition) args.shift();
const report = "reports/" + edition + ".json";
function load(): Batch {
  const b: Batch = existsSync(report) ? JSON.parse(readFileSync(report, "utf8")) : fresh(edition);
  const { summary: _summary, ...snapshot } = b as Batch & { summary?: unknown };
  if (!isDeepStrictEqual({ ...snapshot, trials: [] }, fresh(edition)))
    throw Error("Incompatible report. Preserve it and use a new edition.");
  return b;
}
function printComparison(review: Review, out: string) {
  const groups = compareC1(first as unknown as Review, review);
  mkdirSync("reports", { recursive: true });
  writeFileSync(out, asCsv(groups), { mode: 0o600 });
  console.table(
    groups.map((g) => ({
      model: g.model,
      beforeAsked: g.old.asked,
      afterAsked: g.revised.asked,
      beforePassed: g.old.passed,
      afterPassed: g.revised.passed,
      each: g.old.runs.length,
    })),
  );
  console.log("C1 only. Compared against the archived first round.", out);
}
async function main() {
  if (edition === c1Edition && (args.length === 0 || (args.length === 1 && args[0] === "--compare"))) {
    printComparison(second as unknown as Review, "reports/c1-archived.csv");
    return;
  }
  if (args.length === 1 && args[0] === "--report") {
    if (!existsSync(report)) throw Error("No provider run is available. Report mode makes no API calls.");
    const review = prepare(load());
    const path = "reports/" + edition + "-review.json";
    writeFileSync(path, JSON.stringify(review, null, 2) + "\n", { mode: 0o600 });
    console.log("Replayed without API calls", review.runs.length, "trials.", path);
    console.table(review.scores);
    if (edition === c1Edition && review.runs.length === 6)
      printComparison(review, "reports/" + edition + "-comparison.csv");
    return;
  }

  if (args.length > 1 || (args.length && !["--compare", "--check"].includes(args[0])))
    throw Error("Archived experiments are offline. Use --compare or --report.");
  const { original, comparison, shared, uniqueModelRuns } = modelBatches();
  console.table((first as unknown as Review).scores);
  console.log(
    original.length,
    "original calls and",
    comparison.length,
    "C1 calls,",
    shared,
    "shared,",
    uniqueModelRuns,
    "unique. Offline.",
  );
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Configuration error");
  process.exitCode = 2;
});
