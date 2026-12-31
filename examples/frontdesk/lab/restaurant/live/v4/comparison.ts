import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { evaluate, redact, summarize } from "./archive";
import { csv } from "./csv";
import { ledger, ledgerCSV } from "../v5/costs";
import { preflight, validate, type Round, type Study } from "./study";

export function runComparison(round: Round) {
  const base = "reports/restaurant-cancellation-" + round;
  function read(): Study {
    const study = JSON.parse(readFileSync(base + ".json", "utf8"));
    validate(study, round);
    return study;
  }
  async function main() {
    preflight(round);
    const args = process.argv.slice(2);
    if (!args.length) args.push("--compare");
    const folder = "examples/frontdesk/lab/restaurant/live/" + round + "/";
    if (args.length === 1 && ["--report", "--compare", "--embed"].includes(args[0])) {
      const local = args[0] === "--report";
      const data = local ? redact(read(), round) : JSON.parse(readFileSync(folder + "results.json", "utf8"));
      const rows = evaluate(data, round);
      if (args[0] === "--embed") return process.stdout.write(JSON.stringify(rows));
      if (local) {
        mkdirSync("reports", { recursive: true });
        writeFileSync(base + "-review.json", JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
        writeFileSync(base + ".csv", csv(rows), { mode: 0o600 });
      } else {
        if (csv(rows) !== readFileSync(folder + "results.csv", "utf8")) throw Error("Inconsistent CSV");
      }
      console.table(summarize(rows, round));
      if (round !== "v4") {
        const costs = ledger(rows, round);
        console.table(costs);
        if (local) writeFileSync(base + "-costs.csv", ledgerCSV(costs), { mode: 0o600 });
        else if (ledgerCSV(costs) !== readFileSync(folder + "costs.csv", "utf8"))
          throw Error("Inconsistent cost ledger");
      }
      console.log(
        rows.length,
        "runs, USD",
        rows.reduce((s, r) => s + r.cost, 0).toFixed(8),
        "estimated,",
        rows.reduce((s, r) => s + r.unanswered, 0),
        "unanswered requests.",
      );
      return;
    }

    throw Error("Archived experiment. Use --compare or --report.");
  }
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : "Replay failed");
    process.exitCode = 1;
  });
}
