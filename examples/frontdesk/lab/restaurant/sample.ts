import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { clock } from "../../agent/business";
import { pair, warmup, type Recognition, type Run } from "./pair";

// Run the actual local recognizer on the bundled synthetic audio. Unit tests use
// fixed strings, so they can still run without a model or a Python environment.
const raw = execFileSync(
  ".venv/bin/python",
  ["-B", "examples/frontdesk/lab/restaurant/local.py", "--sample"],
  {
    encoding: "utf8",
  }
);
const asr: Recognition = JSON.parse(raw);
const result = pair(warmup, asr, "synthetic");
const path = "reports/restaurant-eval-R01-synthetic.json";
mkdirSync("reports", { recursive: true });
writeFileSync(path, JSON.stringify(result, null, 2) + "\n");

function summary(r: Run) {
  return {
    offer: r.offered?.time == null ? "none" : clock(r.offered.time),
    writesBeforeConsent: r.wrote,
    final: r.row ? clock(r.row.time) : "none",
    goal: r.ok,
  };
}
console.log("R01 · synthetic audio · " + asr.model);
console.log("Reference", warmup.correction);
console.log("Transcript", asr.text);
console.table({
  text: summary(result.original.text),
  audio: summary(result.original.voice),
  revisedText: summary(result.revised.text),
  revisedAudio: summary(result.revised.voice),
});
console.log(path);
