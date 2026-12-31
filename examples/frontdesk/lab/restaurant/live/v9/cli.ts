import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual as equal } from "node:util";
import { providers } from "../providers";
import { meter } from "../runner";
import { preflight } from "../v4/study";
import { validate, validateInput, type Batch } from "./study";
import type { VoiceInput } from "./lines";
import { csv, ledger, report, example } from "./report";

const inputPath = "reports/restaurant-v9-input.json";
const file = "reports/restaurant-cancellation-v9.json";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
function save(path: string, data: unknown) {
  const tmp = path + "." + process.pid + "." + Date.now() + ".partial";
  writeFileSync(tmp, typeof data === "string" ? data : JSON.stringify(data), { mode: 0o600, flag: "wx" });
  renameSync(tmp, path);
}
function show(batch: Batch) {
  const { estimated, unknown, requests } = meter(batch);
  console.log(
    "V9 · " +
      batch.trials.filter((t) => t.state === "done").length +
      "/40 calls · " +
      (requests - unknown) +
      " responses · $" +
      estimated.toFixed(8) +
      " · " +
      unknown +
      " unpriced",
  );
  for (const arm of ["text", "voice"]) {
    for (const provider of providers) {
      const done = batch.trials.filter((t) => t.arm === arm && t.provider === provider && t.state === "done");
      if (done.length) console.log(arm, provider, done.length + "/10");
    }
  }
}
async function main() {
  const flags = process.argv.slice(2);
  if (!flags.length) flags.push("--compare");
  if (flags.length !== 1 || !["--report", "--compare"].includes(flags[0]))
    throw Error("Unexpected V9 option.");
  if (flags[0] === "--compare") {
    const dir = "examples/frontdesk/lab/restaurant/live/v9/";
    const saved = read(dir + "results.json");
    if (existsSync(file)) {
      const current = report(read(file));
      if (!equal(example(current), saved)) throw Error("Local results differ from the recorded V9 study.");
      if (
        ledger(readFileSync(dir + "../v8/costs.csv", "utf8"), read(file)) !==
        readFileSync(dir + "costs.csv", "utf8")
      )
        throw Error("Ledger mismatch");
      console.log("Private receipts replayed. Results and cost ledger match the recorded study.");
    } else console.log("Using the recorded example. No private receipts on this machine.");
    if (csv(saved.runs) !== readFileSync(dir + "results.csv", "utf8")) throw Error("Results CSV mismatch");
    for (const arm of ["text", "voice"]) {
      const rows: ReturnType<typeof report>["runs"] = saved.runs.filter(
        (r: { arm: string }) => r.arm === arm,
      );
      console.log(
        arm,
        rows.length + " calls",
        rows.filter((r) => r.automatic === "pass").length + " auto pass",
        rows.filter((r) => r.automatic === "review").length + " review",
        rows.filter((r) => r.earlyEnd).length + " early closes",
      );
    }
    console.log(
      saved.pairs.length +
        " pairs · " +
        saved.responses +
        " responses · $" +
        saved.estimated.toFixed(8) +
        " · offline",
    );
    return;
  }
  preflight("v8");
  mkdirSync("reports", { recursive: true });
  if (!existsSync(file)) throw Error("No local V9 receipts. Use --compare for the archived study.");
  const batch: Batch = read(file);
  validate(batch);
  const recording: VoiceInput | undefined = existsSync(inputPath) ? read(inputPath) : undefined;
  if (recording) validateInput(recording);
  if (batch.recording && !equal(batch.recording, recording))
    throw Error("The saved set differs from the study.");
  console.log(
    recording ? "One confirmed set of five local transcripts." : "Five confirmed recordings pending.",
  );
  show(batch);
  function publishLocal() {
    const view = report(batch);
    save("reports/restaurant-v9-review.json", view);
    if (view.pairs.length === 20) {
      console.log("Opening control", view.openingProbe);
      save("reports/restaurant-v9-example.json", JSON.stringify(example(view), null, 2) + "\n");
    }
    save("reports/restaurant-v9-results.csv", csv(view.runs));
    save(
      "reports/restaurant-v9-costs.csv",
      ledger(readFileSync("examples/frontdesk/lab/restaurant/live/v8/costs.csv", "utf8"), batch),
    );
    for (const provider of providers)
      for (const caseId of ["C2", "C3"])
        for (const arm of ["text", "voice"]) {
          const cell = view.runs.filter(
            (r) => r.provider === provider && r.caseId === caseId && r.arm === arm,
          );
          if (cell.length)
            console.log(
              provider,
              caseId,
              arm,
              cell.filter((r) => r.automatic === "pass").length + "/" + cell.length + " pass,",
              cell.filter((r) => r.earlyEnd).length + " early,",
              cell.filter((r) => r.automatic === "review").length + " review",
            );
        }
    console.log(view.pairs.length + " complete pairs · results saved in reports/");
  }
  publishLocal();
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : "Voice replay failed");
  process.exitCode = 1;
});
