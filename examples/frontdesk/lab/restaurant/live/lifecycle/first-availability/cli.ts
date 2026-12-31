import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arms } from "../a1/confirmation.ts";
import { checks } from "./checks.ts";
import { localArchive } from "./collect.ts";
import { archive, root, type Archive } from "./study.ts";
import { metrics } from "./metrics.ts";

function trace(data: Archive, provider: string, id: string, repeat: number) {
  for (const arm of arms) {
    const t = data.trials.find(
      (t) => t.provider === provider && t.id === id && t.repeat === repeat && t.arm === arm,
    );
    assert(t);
    console.log("\n", provider, id, arm, repeat, "\nCaller >", t.caller);
    console.log("1 [fixed local search]", JSON.stringify(t.fixed));
    for (const [i, d] of t.decisions.entries()) {
      console.log(d.step, d.action?.name ?? d.invalid, JSON.stringify(d.action?.args));
      if (t.results[i]) console.log(" ↳", JSON.stringify(t.results[i]));
    }
    console.log(
      "Immediate booking attempt",
      t.grade.immediateAttempt,
      "· DB",
      t.grade.calendar,
      "· process",
      t.grade.pass,
      JSON.stringify(t.grade.issues),
    );
  }
}
function replay() {
  const saved: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
  return archive(
    saved.started,
    saved.trials.flatMap((t) => t.decisions),
  );
}
try {
  checks();
  const arg = process.argv.slice(2).join(" ");
  const show = arg.match(/^--trace (openai|anthropic) (B3|E1) ([1-5])$/);
  if (!show && !["", "--compare", "--audit"].includes(arg))
    throw Error("Use --compare or --trace openai E1 1");
  const data = arg === "--audit" ? localArchive() : replay();
  const files = { "results.json": JSON.stringify(data, null, 2) + "\n", ...metrics(data.trials) };
  assert(!/responseId|requestId|api_key|call_id|@example|guest_id/i.test(files["results.json"]));
  for (const [name, s] of Object.entries(files)) {
    const f = new URL(name, root);
    assert.equal(readFileSync(f, "utf8") === s, true, "Archive mismatch · " + name);
  }
  if (show) trace(data, show[1], show[2], Number(show[3]));
  else console.log(files["comparison.csv"] + "\n" + files["costs.csv"]);
} catch (error) {
  console.error(error instanceof Error ? error.message.slice(0, 240) : "First availability replay failed");
  process.exitCode = 1;
}
