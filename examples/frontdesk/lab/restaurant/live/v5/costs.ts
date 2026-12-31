import { readFileSync } from "node:fs";
import { evaluate, type Row } from "../v4/archive";
import type { Review } from "../review";
import type { Provider } from "../providers";

type Charge = Pick<Row, "provider" | "started" | "cost" | "calls">;
const file = (name: string) =>
  JSON.parse(readFileSync("examples/frontdesk/lab/restaurant/live/" + name + ".json", "utf8"));
const sum = (rows: Charge[], provider?: Provider) =>
  rows.reduce((s, r) => s + (!provider || r.provider === provider ? r.cost : 0), 0).toFixed(8);
export function ledger(latest: Row[], round: "v5" | "v6" | "v7" | "v8" = "v5") {
  const seen = new Set<string>();
  const first: Review = file("first-round.en"),
    v2: Review = file("c1/after");
  const extras: Review[] = file("c1/five").reviews;
  const prior = evaluate(file("v4/results"));
  const batches: [string, Charge[], number][] = [
    ["Original booking and cancellation batch", first.runs, first.summary.meter.unknown],
    ["C1 new V2 runs", v2.runs, v2.summary.meter.unknown],
    [
      "C1 additional V1 to V3 runs",
      extras.flatMap((r) => r.runs),
      extras.reduce((s, r) => s + r.summary.meter.unknown, 0),
    ],
    ["Five scripts V3 vs V4", prior, prior.reduce((s, r) => s + r.unanswered, 0)],
  ];
  const titles = {
    v5: "Taylor V4 vs V5",
    v6: "Taylor V5 vs V6",
    v7: "Taylor V6 vs V7",
    v8: "Taylor V7 vs V8",
  };
  for (const batch of ["v5", "v6", "v7", "v8"] as const) {
    const rows = batch === round ? latest : evaluate(file(batch + "/results"), batch);
    batches.push([titles[batch], rows, rows.reduce((s, r) => s + r.unanswered, 0)]);
    if (batch === round) break;
  }
  for (const [, runs] of batches)
    for (const r of runs) {
      const id = r.provider + "/" + r.started;
      if (seen.has(id)) throw Error("Duplicate experiment charge");
      seen.add(id);
    }
  batches.push([
    "Total",
    batches.flatMap(([, rs]) => rs),
    batches.reduce((s, [, , unknown]) => s + unknown, 0),
  ]);
  return batches.map(([batch, rs, unpriced]) => ({
    batch,
    conversations: rs.length,
    responses: rs.reduce((s, r) => s + r.calls, 0),
    unpriced,
    openaiUSD: sum(rs, "openai"),
    anthropicUSD: sum(rs, "anthropic"),
    estimatedUSD: sum(rs),
  }));
}
export function ledgerCSV(costs: ReturnType<typeof ledger>) {
  return (
    [Object.keys(costs[0]).join(","), ...costs.map((row) => Object.values(row).join(","))].join("\n") + "\n"
  );
}
