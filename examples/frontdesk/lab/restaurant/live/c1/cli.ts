import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { fresh, edition, type Batch } from "../runner";
import { prepare, type Review } from "../review";
import { compareFive, fiveCsv, type NewEvidence } from "./evidence";
import { series, c1Edition, type SeriesEdition, originalLookup, v3Lookup } from "./change";
import { schedule } from "./schedule";
import first from "../first-round.en.json";
import second from "./after.json";
import saved from "./five.json";

const file = (id: string) => "reports/" + id + ".json";
const read = (id: string): Batch => JSON.parse(readFileSync(file(id), "utf8"));

const tasks = schedule();

function readSeries() {
  const seen = new Set<string>();
  const index = (batch: Batch) => {
    for (const t of batch.trials.filter((t) => t.caseId === "C1"))
      for (const r of t.receipts) {
        if (seen.has(r.responseId)) throw Error("Repeated API response in C1 experiments.");
        seen.add(r.responseId);
      }
  };
  for (const [id, snapshot] of [
    [edition, first],
    [c1Edition, second],
  ] as const) {
    if (!existsSync(file(id))) continue; // The shareable snapshots are sufficient for a clean checkout.
    const b = read(id);
    if (!isDeepStrictEqual(prepare(b), snapshot))
      throw Error("Saved baseline differs from published C1 evidence.");
    index(b);
  }
  const batches = new Map<SeriesEdition, Batch>();
  for (const id of series) {
    const b = existsSync(file(id)) ? read(id) : fresh(id);
    if (b.edition !== id) throw Error("Unexpected edition in " + file(id));
    prepare(b);
    index(b);
    batches.set(id, b);
  }
  return batches;
}
function results(batches: Map<SeriesEdition, Batch>) {
  const reviews = series.map((id) => prepare(batches.get(id)!));
  const stats = reviews.flatMap((r) =>
    r.summary.rows.map((s) => ({
      batch: r.edition,
      model: s.provider,
      done: s.finished,
      passed: s.pass,
      missed: s.miss,
      review: s.review,
      errors: s.errors,
      responses: s.calls,
      usd: s.usd.toFixed(7),
    })),
  );
  console.table(stats);
  const n = reviews.reduce((s, r) => s + r.runs.length, 0);
  console.log(
    n,
    "of 18 additional C1 episodes complete. Estimated USD",
    reviews.reduce((s, r) => s + r.summary.meter.estimated, 0).toFixed(8),
  );
  return reviews;
}

function compare(payload: NewEvidence, out: string) {
  const groups = compareFive(first as unknown as Review, second as unknown as Review, payload);
  mkdirSync("reports", { recursive: true });
  writeFileSync(out, fiveCsv(groups), { mode: 0o600 });
  console.table(
    groups.flatMap((g) =>
      g.stages.map((s) => ({
        model: g.model,
        version: s.version,
        asked: s.asked,
        passed: s.passed,
        review: s.review,
        n: s.runs.length,
        order: s.runs.map((r) => r.automatic).join(" "),
      })),
    ),
  );
  console.log("All 30 C1 conversations. Chronological within each model and version.", out);
}
async function main() {
  const args = process.argv.slice(2);
  const mode = args[0] ?? "--compare";
  if (args.length > 1 || !["--check", "--report", "--compare"].includes(mode))
    throw Error("Archived experiment. Use --check, --compare or --report.");
  if (mode === "--compare") {
    if ([edition, c1Edition, ...series].every((id) => existsSync(file(id)))) {
      const batches = readSeries();
      const reviews = series.map((id) => prepare(batches.get(id)!));
      if (!isDeepStrictEqual({ originalLookup, v3Lookup, reviews }, saved))
        throw Error("Local C1 receipts differ from the published five-run comparison.");
    }
    compare(saved as unknown as NewEvidence, "reports/c1-five-archived.csv");
    return;
  }
  if (mode === "--report") {
    const reviews = results(readSeries());
    if (reviews.flatMap((r) => r.runs).length !== tasks.length)
      throw Error("Finish all 18 C1 trials before exporting.");
    const payload = { originalLookup, v3Lookup, reviews };
    compare(payload, "reports/restaurant-c1-five.csv");
    writeFileSync("reports/restaurant-c1-five-review.json", JSON.stringify(payload, null, 2) + "\n", {
      mode: 0o600,
    });
    console.log("Verified the model calls, simulation and scores offline.");
    return;
  }
  results(readSeries());
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Experiment failed");
  process.exitCode = 2;
});
