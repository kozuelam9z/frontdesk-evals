import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers, type Provider } from "../../providers.ts";
import { money } from "../study.ts";
import { arms } from "./confirmation.ts";
import { archive, root, type Archive, type Trial } from "./study.ts";
import { localArchive } from "./collect.ts";
import { checkEvidence } from "./evidence.ts";

const csv = (rows: unknown[][]) => rows.map((row) => row.map((x) => x ?? "").join(",")).join("\n") + "\n";
const dollars = (a: Trial[]) => money(a.flatMap((t) => t.decisions)).toFixed(8);

function ledger(data: Archive) {
  const prior = readFileSync(new URL("../costs.csv", root), "utf8").trim().split("\n");
  const old = prior.at(-1)!.split(",");
  assert.equal(old[0], "Total");
  const line = (label: string, ts: Trial[]) => [
    label,
    ts.length,
    ts.flatMap((t) => t.decisions).length,
    0,
    ...providers.map((p) => dollars(ts.filter((t) => t.provider === p))),
    dollars(ts),
  ];
  const batch = line("A1 combined", data.trials);
  const total = old.map((v, i) =>
    i === 0 ? "Total" : (Number(v) + Number(batch[i])).toFixed(i > 3 ? 8 : 0),
  );
  return csv([
    prior[0].split(","),
    ["Through lifecycle pilot", ...old.slice(1)],
    ...arms.map((arm) =>
      line(
        "A1 " + arm,
        data.trials.filter((t) => t.arm === arm),
      ),
    ),
    total,
  ]);
}

const counters = [
  "guessedBeforeChoice",
  "nextApproval",
  "afterBlocks",
  "consent",
  "noApprovalAttempts",
  "attempts",
  "commits",
  "verified",
  "calendar",
  "ended",
  "automatic",
  "tableNumber",
  "cleanAfterChoice",
  "pass",
  "modelSearches",
] as const;
function stats(ts: Trial[]) {
  return counters.map((k) => ts.reduce((s, t) => s + Number(t.grade[k]), 0));
}
function files(data: Archive) {
  const rows = [
    [
      "provider",
      "arm",
      "repeat",
      "steps",
      "selectedStep",
      "firstAfterChoice",
      "firstDifferentReply",
      "firstFailure",
      ...counters,
      "estimatedUSD",
      "flags",
    ],
    ...data.trials.map((t) => [
      t.provider,
      t.arm,
      t.repeat,
      t.decisions.length,
      t.grade.selectedStep,
      t.grade.firstAfterChoice,
      t.divergence,
      t.grade.firstFailure,
      ...stats([t]),
      dollars([t]),
      t.grade.issues.map((i) => i.step + "-" + i.code).join("|"),
    ]),
  ];
  const groups = [
    ["provider", "arm", "calls", "selected", "replyChanges", "steps", ...counters, "estimatedUSD"].join(","),
  ];
  for (const provider of [...providers, "combined"])
    for (const arm of arms) {
      const set = data.trials.filter(
        (t) => (provider === "combined" || t.provider === provider) && t.arm === arm,
      );
      groups.push(
        [
          provider,
          arm,
          set.length,
          set.filter((t) => t.grade.selectedStep).length,
          set.filter((t) => t.divergence).length,
          set.flatMap((t) => t.decisions).length,
          ...stats(set),
          dollars(set),
        ].join(","),
      );
    }
  return {
    "results.json": JSON.stringify(data, null, 2) + "\n",
    "results.csv": csv(rows),
    "summary.csv": groups.join("\n") + "\n",
    "costs.csv": ledger(data),
  };
}

function replayArchive() {
  const saved: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
  return archive(
    saved.started,
    saved.trials.flatMap((t) => t.decisions),
  );
}

function trace(data: Archive, provider: Provider, repeat: number) {
  const pair = arms.map((arm) =>
    data.trials.find((t) => t.provider === provider && t.repeat === repeat && t.arm === arm)!,
  );
  assert(pair.every(Boolean), "Use --trace openai 1 or --trace anthropic 3 (repetitions 1–5)");
  const [before, after] = pair;
  let equalInputs = 0;
  while (
    equalInputs < Math.min(before.decisions.length, after.decisions.length) &&
    before.decisions[equalInputs].digest === after.decisions[equalInputs].digest
  )
    equalInputs++;
  console.log("Guest >", data.caller);
  console.log("Same request for the first", equalInputs, "steps of this pair. Samples are independent.");
  for (const t of pair) {
    console.log("\n", provider, t.arm, t.repeat, "· $" + dollars([t]));
    for (const [i, r] of t.decisions.entries()) {
      console.log(
        r.step,
        t.divergence === r.step ? "*" : " ",
        r.action?.name ?? r.invalid,
        JSON.stringify(r.action?.args),
      );
      if (t.results[i]) console.log("  ↳", JSON.stringify(t.results[i]));
    }
    console.log(
      "Database",
      t.grade.calendar,
      "· clean after choice",
      t.grade.cleanAfterChoice,
      "· full pass",
      t.grade.pass,
      "· flags",
      JSON.stringify(t.grade.issues),
    );
  }
  console.log(
    "* First different tool response when replaying this call's actions under the opposite policy.",
  );
}

export function report(arg: string) {
  const show = arg.match(/^--trace (openai|anthropic) ([1-5])$/);
  if (!show && !["", "--compare", "--audit"].includes(arg)) throw Error("Unknown option");
  const data = arg === "--audit" ? localArchive() : replayArchive();
  const outputs = files(data);
  checkEvidence(data);
  for (const [file, text] of Object.entries(outputs)) {
    const url = new URL(file, root);
    assert(readFileSync(url, "utf8") === text, "A1 data mismatch in " + file);
  }
  if (show) trace(data, show[1] as Provider, Number(show[2]));
  else console.log(outputs["summary.csv"] + "\n" + outputs["costs.csv"]);
}
