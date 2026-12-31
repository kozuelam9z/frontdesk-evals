import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { providers } from "./providers";
import { isDeepStrictEqual as equal } from "node:util";
import { makeReport, type Control, type ControlBatch, type Review } from "./controlled-report";
export function runControl<A extends string, B extends ControlBatch<A>>(
  study: Control<A, B>,
  review: Review,
  version: 10 | 11,
) {
  const { preflight, arms } = study;
  const { csv, evidence, ledger, report } = makeReport(study, review, version);
  type Evidence = ReturnType<typeof evidence>;
  const label = "V" + version;
  const file = "reports/restaurant-cancellation-v" + version + ".json";
  async function main() {
    const args = process.argv.slice(2);
    if (!args.length) args.push("--compare");
    if (args.length > 1 || (args.length && !["--report", "--compare", "--embed"].includes(args[0])))
      throw Error("Unknown " + label + " option.");
    preflight();
    const dir = "examples/frontdesk/lab/restaurant/live/v" + version + "/",
      local = "reports/restaurant-v" + version + "-";
    const read = (path: string) => readFileSync(path, "utf8");
    const exporting = args[0] === "--report";
    const data: Evidence = exporting
      ? evidence(JSON.parse(read(file)))
      : JSON.parse(read(dir + "results.json"));
    const view = report(data);
    if (args[0] === "--embed") {
      process.stdout.write(JSON.stringify(view));
      return;
    }
    const outputs = {
      "results.csv": csv(view),
      "costs.csv": ledger(data, read(dir + "../v" + (version - 1) + "/costs.csv")),
    };
    if (exporting) {
      for (const [name, value] of Object.entries({
        ...outputs,
        "results.json": JSON.stringify(data, null, 2) + "\n",
      }))
        writeFileSync(local + name, value, { mode: 0o600 });
    } else {
      for (const [name, value] of Object.entries(outputs))
        if (read(dir + name) !== value) throw Error(name + " mismatch");
      if (existsSync(file) && !equal(evidence(JSON.parse(read(file))), data))
        throw Error("The local run differs from the recorded example.");
    }
    for (const provider of providers)
      for (const caseId of ["C2", "C3"])
        for (const arm of arms) {
          const cell = view.runs.filter(
            (t) => t.provider === provider && t.caseId === caseId && t.arm === arm,
          );
          console.log(
            provider,
            caseId,
            arm,
            "·",
            cell.filter(
              (t) => t.first === (version === 10 ? "lookup_reservations(Taylor)" : "ask_guest(full_name)"),
            ).length,
            version === 10 ? "surname searches first ·" : "full name first ·",
            cell.filter((t) => t.automatic === "pass").length,
            "pass ·",
            cell.filter((t) => t.automatic === "review").length,
            "review ·",
            cell.filter((t) => t.reviewed === "pass").length,
            "passed after review ·",
            cell.filter((t) => t.earlyEnd).length,
            "early",
          );
        }
    console.log(
      view.pairs.length +
        " pairs · " +
        view.responses +
        " responses · " +
        view.unknown +
        " unpriced · $" +
        view.estimated.toFixed(8) +
        " · offline replay",
    );
  }
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : label + " replay failed");
    process.exitCode = 1;
  });
}
