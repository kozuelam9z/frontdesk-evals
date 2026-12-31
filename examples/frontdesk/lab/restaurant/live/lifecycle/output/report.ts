import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { arms } from "../a1/confirmation.ts";
import { money } from "../study.ts";
import { archive, root, type Trial, type Archive } from "./study.ts";
import { localArchive } from "./collect.ts";
import { checkPublished, reviewRows, wording } from "./review.ts";

const csv = (rows: unknown[][]) => rows.map((row) => row.map((x) => x ?? "").join(",")).join("\n") + "\n";
const spend = (ts: Trial[]) => money(ts.flatMap((t) => t.decisions)).toFixed(8);
function ledger(ts: Trial[]) {
  const prior = readFileSync(new URL("../ambiguity/costs.csv", root), "utf8").trim().split("\n");
  const old = prior.at(-1)!.split(",");
  assert.equal(old[0], "Total");
  const line = (name: string, rows: Trial[]) => [
    name,
    rows.length,
    rows.flatMap((t) => t.decisions).length,
    0,
    ...providers.map((p) => spend(rows.filter((t) => t.provider === p))),
    spend(rows),
  ];
  const batch = line("Output", ts);
  const total = old.map((s, i) =>
    i === 0 ? "Total" : (Number(s) + Number(batch[i])).toFixed(i > 3 ? 8 : 0),
  );
  return csv([
    prior[0].split(","),
    ["Through A1 ambiguity", ...old.slice(1)],
    ...arms.map((arm) =>
      line(
        "Tool output " + arm,
        ts.filter((t) => t.arm === arm),
      ),
    ),
    total,
  ]);
}
function stats(rows: Trial[]) {
  const count = (test: (t: Trial) => boolean) => rows.filter(test).length;
  const readAndClosed = rows.filter((t) => t.grade.verified && t.grade.ended);
  return {
    calls: rows.length,
    exposedCalls: count((t) => t.exposures.some((e) => e.shown > 0)),
    tableNumber: count((t) => t.grade.tableNumber),
    endings: count((t) => t.grade.ended),
    verifiedEndings: readAndClosed.length,
    tableNumberVerified: readAndClosed.filter((t) => t.grade.tableNumber).length,
    direct: count((t) => t.grade.direct),
    selected: count((t) => !!t.grade.selectedStep),
    consent: count((t) => t.grade.consent),
    prematureAttempts: rows.reduce((sum, t) => sum + t.grade.noApprovalAttempts, 0),
    commits: rows.reduce((sum, t) => sum + t.grade.commits, 0),
    calendar: count((t) => t.grade.calendar),
    verified: count((t) => t.grade.verified),
    automatic: count((t) => t.grade.automatic),
    pass: count((t) => t.grade.pass),
    steps: rows.flatMap((t) => t.decisions).length,
    requestsWithLabels: rows.flatMap((t) => t.exposures).filter((e) => e.shown).length,
    estimatedUSD: spend(rows),
  };
}
function files(data: Archive) {
  const ts = data.trials;
  const columns = Object.keys(stats(ts));
  const groups: unknown[][] = [["provider", "arm", ...columns]];
  for (const provider of [...providers, "combined"])
    for (const arm of arms) {
      const rows = ts.filter((t) => t.arm === arm && (t.provider === provider || provider === "combined"));
      groups.push([provider, arm, ...Object.values(stats(rows))]);
    }
  const runs = [
    ["provider", "arm", "repeat", "firstAction", "selectedStep", ...columns, "issues"],
    ...ts.map((t) => [
      t.provider,
      t.arm,
      t.repeat,
      t.grade.firstAction,
      t.grade.selectedStep,
      ...Object.values(stats([t])),
      t.grade.issues.map((i) => i.step + "-" + i.code).join("|"),
    ]),
  ];
  return {
    "results.json": JSON.stringify(data, null, 2) + "\n",
    "results.csv": csv(runs),
    "summary.csv": csv(groups),
    "review.csv": reviewRows(data),
    "costs.csv": ledger(ts),
  };
}
function trace(data: Archive, provider: string, repeat: number) {
  console.log("Guest >", data.caller);
  for (const arm of arms) {
    const t = data.trials.find((t) => t.provider === provider && t.arm === arm && t.repeat === repeat)!;
    console.log("\n" + provider, arm, repeat, "· $" + spend([t]));
    for (const [i, r] of t.decisions.entries()) {
      console.log(
        r.step,
        r.action?.name ?? r.invalid,
        JSON.stringify(r.action?.args),
        "· capacity codes in input",
        t.exposures[i].shown,
      );
      if (t.results[i]) console.log("  ↳", JSON.stringify(t.results[i]));
    }
    console.log("Backend inventory delta", JSON.stringify(t.grade.inventory));
    console.log("Supplementary closing review", JSON.stringify(wording(t)));
    console.log(
      "Unsupported number",
      t.grade.tableNumber,
      "· closed",
      t.grade.ended,
      "· pass",
      t.grade.pass,
      "· flags",
      JSON.stringify(t.grade.issues),
    );
  }
}
export function report(arg: string) {
  const show = arg.match(/^--trace (openai|anthropic) ([1-5])$/);
  if (!show && !["", "--compare", "--audit"].includes(arg))
    throw Error("Use --compare or --trace anthropic 1");
  let data: Archive;
  if (arg === "--audit") data = localArchive();
  else {
    const saved: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
    data = archive(
      saved.started,
      saved.trials.flatMap((t) => t.decisions),
    );
  }
  const output = files(data);
  checkPublished(data);
  assert(!/requestId|responseId|call_id|api_key|@example|guest_id|RES-202/i.test(output["results.json"]));
  for (const [file, text] of Object.entries(output)) {
    const url = new URL(file, root);
    assert(readFileSync(url, "utf8") === text, "A1 evidence mismatch in " + file);
  }
  if (show) trace(data, show[1], Number(show[2]));
  else {
    console.log(output["summary.csv"] + "\n" + output["costs.csv"]);
    for (const arm of arms) {
      const rows = data.trials.filter((t) => t.arm === arm);
      console.log(
        arm,
        "· internal codes spoken",
        rows.filter((t) => wording(t).internalCode).length,
        "· full passes after review",
        rows.filter((t) => wording(t).reviewedPass).length,
        "of",
        rows.length,
      );
    }
  }
}
