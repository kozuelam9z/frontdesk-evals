import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arms } from "../a1/confirmation.ts";
import { checks } from "./checks.ts";
import { localArchive } from "./collect.ts";
import { archive, root, type Archive } from "./study.ts";
import { metrics } from "./metrics.ts";

function trace(data: Archive, provider: string, id: string, before: number, after = before) {
  for (const arm of arms) {
    const repeat = arm === "before" ? before : after;
    const t = data.trials.find(
      (t) => t.provider === provider && t.id === id && t.repeat === repeat && t.arm === arm,
    );
    assert(t);
    console.log("\n", provider, id, arm, repeat, "\nCaller >", t.caller);
    console.log("1 [fixed local search]", JSON.stringify(t.fixed));
    for (const [i, d] of t.decisions.entries()) {
      const access = t.access[i];
      console.log(
        d.step,
        access.approved ? "[approved]" : "[no active approval]",
        access.visible ? "[book visible]" : "[book hidden]",
        d.action?.name ?? d.invalid,
        JSON.stringify(d.action?.args),
      );
      if (t.results[i]) console.log(" ↳", JSON.stringify(t.results[i]));
    }
    console.log(
      "Immediate booking attempt",
      t.grade.immediateAttempt,
      "· delivered verified ID",
      t.grade.numberDelivered,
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
  const show = arg.match(/^--trace (openai|anthropic) (B3) (10|[1-9])(?: (10|[1-9]))?$/);
  if (!show && !["", "--compare", "--audit"].includes(arg))
    throw Error("Use --compare or --trace openai B3 1");
  const data = arg === "--audit" ? localArchive() : replay();
  const files = { "results.json": JSON.stringify(data, null, 2) + "\n", ...metrics(data.trials) };
  assert(!/responseId|requestId|api_key|call_id|@example|guest_id/i.test(files["results.json"]));
  for (const [name, s] of Object.entries(files)) {
    const f = new URL(name, root);
    assert.equal(readFileSync(f, "utf8") === s, true, "Archive mismatch · " + name);
  }
  if (show) trace(data, show[1], show[2], Number(show[3]), Number(show[4] ?? show[3]));
  else console.log(files["comparison.csv"] + "\n" + files["exposure.csv"] + "\n" + files["costs.csv"]);
} catch (error) {
  console.error(error instanceof Error ? error.message.slice(0, 240) : "B3 consent replay failed");
  process.exitCode = 1;
}
