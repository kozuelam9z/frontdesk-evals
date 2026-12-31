import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arms } from "../a1/confirmation.ts";
import { archive, root, type Archive } from "./study.ts";
import { localArchive } from "./collect.ts";
import { checks } from "./checks.ts";
import { csv, dollars, table } from "../regression/metrics.ts";
import { diagnostics } from "../regression/diagnostics.ts";
import { costs } from "./costs.ts";
import { chart } from "./chart.ts";

function files(data: Archive) {
  const rows = data.trials.flatMap((t) =>
    t.decisions.map((r, i) => {
      const { fields, pending, approved, visible } = t.exposure[i];
      return [
        t.provider,
        t.id,
        t.arm,
        t.repeat,
        r.step,
        pending,
        approved,
        visible,
        fields,
        t.arm === "before" ? fields : 0,
        r.action?.name,
        t.results[i]?.blocked,
        t.results[i]?.submitted,
      ];
    }),
  );
  return {
    "results.json": JSON.stringify(data, null, 2) + "\n",
    ...table(data.trials),
    ...diagnostics(data.trials),
    ...costs(data.trials),
    "outcomes.svg": chart(data.trials),
    "access.csv": csv([
      [
        "provider",
        "case",
        "arm",
        "repeat",
        "step",
        "unresolvedChoice",
        "bookingConsent",
        "bookVisible",
        "rawTableFieldsInHistory",
        "modelTableFieldsInHistory",
        "action",
        "blocked",
        "submitted",
      ],
      ...rows,
    ]),
  };
}
function trace(data: Archive, p: string, id: string, repeat: number) {
  for (const arm of arms) {
    const t = data.trials.find(
      (t) => t.provider === p && t.id === id.toUpperCase() && t.arm === arm && t.repeat === repeat,
    );
    assert(t, "Unknown scenario");
    console.log("\n", p, t.id, arm, repeat, t.source, "· $" + dollars([t]));
    console.log("Caller >", t.caller);
    for (const [i, r] of t.decisions.entries()) {
      const { approved, visible, pending } = t.exposure[i];
      console.log(
        r.step,
        { bookingConsent: approved, bookVisible: visible, pending },
        r.action ?? r.invalid,
        "→",
        t.results[i],
      );
    }
    console.log(
      t.grade.pass ? "PASS" : "FAIL",
      t.grade.issues,
      "Calendar",
      t.grade.calendar,
      "Verified",
      t.grade.verified,
    );
  }
}
export function report(arg: string) {
  const show = arg.match(/^--trace (openai|anthropic) ([a-zA-Z]\d) ([1-5])$/);
  if (!show && !["", "--compare", "--audit"].includes(arg))
    throw Error("Use --compare or --trace openai A1 1");
  let data: Archive;
  if (arg === "--audit") data = localArchive();
  else {
    const saved: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
    data = archive(
      saved.started,
      saved.trials.flatMap((t) => t.decisions),
    );
  }
  const computed = files(data);
  assert(!/responseId|requestId|api_key|call_id|@example|guest_id/i.test(computed["results.json"]));
  for (const [file, text] of Object.entries(computed)) {
    const path = new URL(file, root);
    assert(readFileSync(path, "utf8") === text, "Evidence mismatch · " + file);
  }
  if (show) trace(data, show[1], show[2], Number(show[3]));
  else console.log(computed["comparison.csv"] + "\n" + computed["rounds.csv"]);
}

checks();
report(process.argv.slice(2).join(" "));
