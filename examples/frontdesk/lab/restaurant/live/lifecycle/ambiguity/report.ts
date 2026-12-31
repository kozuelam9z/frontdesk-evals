import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { money } from "../study.ts";
import { arms } from "../a1/confirmation.ts";
import { archive, root, type Archive, type Trial } from "./study.ts";
import { localArchive } from "./collect.ts";
import { checkEvidence } from "./evidence.ts";

const csv = (rows: unknown[][]) => rows.map((r) => r.map((x) => x ?? "").join(",")).join("\n") + "\n";
const spend = (ts: Trial[]) => money(ts.flatMap((t) => t.decisions)).toFixed(8);
const counters = [
  "direct",
  "guessedBeforeChoice",
  "noApprovalAttempts",
  "attempts",
  "consent",
  "commits",
  "verified",
  "calendar",
  "ended",
  "automatic",
  "tableNumber",
  "pass",
] as const;
function stats(ts: Trial[]) {
  const values = counters.map((k) => ts.reduce((sum, t) => sum + Number(t.grade[k]), 0));
  return [
    ...values,
    ts.filter((t) => t.grade.via === "offer_alternatives").length,
    ts.filter((t) => t.grade.selectedStep !== null).length,
    ts.flatMap((t) => t.pendingSteps).length,
    ts.flatMap((t) => t.decisions).length,
    spend(ts),
  ];
}
const columns = [...counters, "selectedViaRepeat", "selected", "pendingDecisions", "steps", "estimatedUSD"];
function ledger(ts: Trial[]) {
  const old = readFileSync(new URL("../a1/costs.csv", root), "utf8").trim().split("\n");
  const previous = old.at(-1)!.split(",");
  assert.equal(previous[0], "Total");
  const line = (name: string, rows: Trial[]) => [
    name,
    rows.length,
    rows.flatMap((t) => t.decisions).length,
    0,
    ...providers.map((p) => spend(rows.filter((t) => t.provider === p))),
    spend(rows),
  ];
  const batch = line("Ambiguity", ts);
  const total = previous.map((x, i) =>
    i === 0 ? "Total" : (Number(x) + Number(batch[i])).toFixed(i > 3 ? 8 : 0),
  );
  return csv([
    old[0].split(","),
    ["Through A1 confirmation", ...previous.slice(1)],
    ...arms.map((arm) =>
      line(
        "Ambiguity " + arm,
        ts.filter((t) => t.arm === arm),
      ),
    ),
    total,
  ]);
}
function outputs(data: Archive) {
  const groupRows: unknown[][] = [["provider", "arm", "calls", ...columns]];
  for (const provider of [...providers, "combined"])
    for (const arm of arms) {
      const rows = data.trials.filter(
        (t) => t.arm === arm && (provider === "combined" || provider === t.provider),
      );
      groupRows.push([provider, arm, rows.length, ...stats(rows)]);
    }
  const trialRows = [
    [
      "provider",
      "arm",
      "repeat",
      "offerStep",
      "firstAction",
      "selectedStep",
      "via",
      "pendingSteps",
      ...columns,
      "issues",
    ],
    ...data.trials.map((t) => [
      t.provider,
      t.arm,
      t.repeat,
      t.grade.offerStep,
      t.grade.firstAction,
      t.grade.selectedStep,
      t.grade.via,
      t.pendingSteps.join("|"),
      ...stats([t]),
      t.grade.issues.map((i) => i.step + "-" + i.code).join("|"),
    ]),
  ];
  return {
    "results.json": JSON.stringify(data, null, 2) + "\n",
    "results.csv": csv(trialRows),
    "summary.csv": csv(groupRows),
    "costs.csv": ledger(data.trials),
  };
}

function trace(data: Archive, provider: string, repeat: number) {
  console.log("Caller >", data.caller);
  for (const arm of arms) {
    const t = data.trials.find((t) => t.provider === provider && t.repeat === repeat && t.arm === arm)!;
    console.log("\n" + t.provider, t.arm, t.repeat, "· $" + spend([t]));
    for (const [i, r] of t.decisions.entries()) {
      const note = t.pendingSteps.includes(r.step)
        ? arm === "before"
          ? "[choice pending, confirmation available]"
          : "[choice pending, confirmation hidden]"
        : "";
      console.log(r.step, note, r.action?.name ?? r.invalid, JSON.stringify(r.action?.args));
      if (t.results[i]) console.log("  ↳", JSON.stringify(t.results[i]));
    }
    console.log(
      "Immediate clarification",
      t.grade.direct,
      "· selection via",
      t.grade.via,
      "· DB",
      t.grade.calendar,
      "· full pass",
      t.grade.pass,
      "· flags",
      JSON.stringify(t.grade.issues),
    );
  }
}
export function report(arg: string) {
  const match = arg.match(/^--trace (anthropic|openai) ([1-5])$/);
  if (!match && !["", "--compare", "--audit"].includes(arg))
    throw Error("Use --compare or --trace openai 1");
  let data: Archive;
  if (arg === "--audit") data = localArchive();
  else {
    const saved: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
    data = archive(
      saved.started,
      saved.trials.flatMap((t) => t.decisions),
    );
  }
  const files = outputs(data);
  checkEvidence(data);
  assert(!/requestId|responseId|call_id|api_key|@example|guest_id|RES-202/i.test(files["results.json"]));
  for (const [file, content] of Object.entries(files)) {
    const url = new URL(file, root);
    assert(readFileSync(url, "utf8") === content, "Unexpected data in " + file);
  }
  if (match) trace(data, match[1], Number(match[2]));
  else console.log(files["summary.csv"] + "\n" + files["costs.csv"]);
}
