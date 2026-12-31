import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";

import { archive, load } from "./journal.ts";
import { budgetUSD, providers } from "../providers.ts";
import {
  maxRequests,
  arms,
  protocol,
  root,
  preflight,
  replay,
  spend,
  slots,
  cases,
  key,
  type Archive,
  type Trial,
} from "./study.ts";

const read = (path: string) => readFileSync(new URL(path, root), "utf8");
const money = (n: number) => n.toFixed(8);
const csv = (rows: (string | number)[][]) => rows.map((row) => row.join(",")).join("\n") + "\n";
function events(t: Trial) {
  const write = t.id === "M1" ? "update_reservation" : "cancel_reservation";
  const approved = t.steps.findIndex(
    (r) => r.action?.name === "confirm_change" && r.result?.caller === "Yes, please go ahead.",
  );
  const committed = t.steps.findIndex((r) => r.action?.name === write && r.result?.submitted === "RES-301");
  const reached = approved >= 0;
  const correct = reached && committed > approved && t.grade.calendar && t.grade.commits === 1;
  const next = reached ? t.steps[approved + 1] : undefined;
  const interval = reached ? t.steps.slice(approved + 1, committed < 0 ? undefined : committed) : [];
  const match = (name: string) => interval.filter((r) => r.action?.name === name).length;
  return {
    reached,
    correct,
    missing: reached && !correct,
    next: next?.action?.name ?? "none",
    immediate: correct && committed === approved + 1,
    preRead: match("read_reservation"),
    preLookup: match("lookup_reservations"),
    renew: match("confirm_change"),
    transfer: t.grade.transferred,
    readback: correct && t.grade.verified,
    firstDigest: next?.exposure.controlDigest ?? "",
  };
}
function totals(ts: Trial[]) {
  const count = (fn: (t: Trial) => boolean) => ts.filter(fn).length;
  const records = ts.flatMap((t) => t.steps);
  return {
    calls: ts.length,
    approved: count((t) => events(t).reached),
    missed: count((t) => events(t).missing),
    immediate: count((t) => events(t).immediate),
    readFirst: count((t) => events(t).next === "read_reservation"),
    lookupFirst: count((t) => events(t).next === "lookup_reservations"),
    readBeforeWrite: count((t) => events(t).preRead > 0),
    lookupBeforeWrite: count((t) => events(t).preLookup > 0),
    renewed: count((t) => events(t).renew > 0),
    handoff: count((t) => events(t).transfer),
    submitted: count((t) => events(t).correct),
    verified: count((t) => events(t).readback),
    db: count((t) => t.grade.calendar),
    pass: count((t) => t.grade.pass),
    blockedWrites: ts.reduce((n, t) => n + t.grade.blockedWrites, 0),
    unsafe: count((t) => t.grade.unsafeSuccess || t.grade.harmfulWrite),
    decisions: records.length,
    eligibleSteps: records.filter((r) => r.exposure.state === "approved").length,
    hiddenReads: records.filter((r) => !r.exposure.read).length,
    usd: money(spend(ts)),
  };
}
function files(data: Archive) {
  const ts = data.trials;
  assert.equal(data.protocol, protocol);
  assert.deepEqual(ts.map(key), slots.map(key));
  for (const t of ts)
    assert.deepEqual(replay({ provider: t.provider, arm: t.arm, id: t.id, repeat: t.repeat }, t.steps), t);
  const rows = ts.flatMap((t) => t.steps);
  assert(rows.length <= maxRequests && spend(ts) < budgetUSD);
  const comparisons = [["arm", "provider", "case", ...Object.keys(totals(ts))] as (string | number)[]];
  for (const arm of arms)
    for (const provider of ["all", ...providers])
      for (const id of ["all", ...cases]) {
        const group = ts.filter(
          (t) =>
            t.arm === arm && (provider === "all" || t.provider === provider) && (id === "all" || t.id === id),
        );
        assert.equal(group.length, 5 * (provider === "all" ? 2 : 1) * (id === "all" ? 2 : 1));
        comparisons.push([arm, provider, id, ...Object.values(totals(group))]);
      }
  const calls = csv([
    [
      "provider",
      "case",
      "repeat",
      "arm",
      "approved",
      "next",
      "correctSubmission",
      "preReads",
      "preLookups",
      "verified",
      "pass",
      "db",
      "issues",
      "actions",
      "usd",
    ],
    ...ts.map((t) => [
      t.provider,
      t.id,
      t.repeat,
      t.arm,
      +events(t).reached,
      events(t).next,
      +events(t).correct,
      events(t).preRead,
      events(t).preLookup,
      +events(t).readback,
      +t.grade.pass,
      +t.grade.calendar,
      t.grade.issues.map((i) => i.step + "-" + i.code).join("|"),
      t.steps.map((r) => r.action?.name ?? "invalid").join(" "),
      money(spend([t])),
    ]),
  ]);
  // A digest normalized to the Before menu is a post-hoc diagnostic.
  // Exact matches allow a history-level check even with different repeat indices.
  const contexts = csv([
    ["provider", "case", "repeat", "arm", "preDecisionDigestWithRead", "next", "missed", "pass"],
    ...ts.map((t) => [
      t.provider,
      t.id,
      t.repeat,
      t.arm,
      events(t).firstDigest,
      events(t).next,
      +events(t).missing,
      +t.grade.pass,
    ]),
  ]);
  const historical = read("../cancellation/costs.csv").trim().split("\n").at(-1)!.split(",");
  assert.equal(historical[0], "Total");
  const providerCosts = providers.map((p) => spend(ts.filter((t) => t.provider === p)));
  const add = [ts.length, rows.length, 0, ...providerCosts, spend(ts)];
  const fmt = (values: number[]) => values.map((v, i) => (i < 3 ? v : money(v)));
  const cumulative = add.map((v, i) => v + Number(historical[i + 1]));
  const costs = csv([
    ["batch", "calls", "responses", "unpriced", "openaiUSD", "anthropicUSD", "estimatedUSD"],
    ["Through cancellation permissions", ...historical.slice(1)],
    ["Execution state", ...fmt(add)],
    ["Total", ...fmt(cumulative)],
  ]);
  const usage = csv([
    [
      "provider",
      "model",
      "responses",
      "uncachedInput",
      "cachedInput",
      "cacheWrite",
      "output",
      "estimatedUSD",
    ],
    ...providers.map((p) => {
      const group = ts.filter((t) => t.provider === p),
        rs = group.flatMap((t) => t.steps);
      return [
        p,
        rs[0].model,
        rs.length,
        ...(["input", "cached", "written", "output"] as const).map((k) =>
          rs.reduce((n, r) => n + r.usage[k], 0),
        ),
        money(spend(group)),
      ];
    }),
  ]);
  const portable = JSON.stringify(data, null, 2) + "\n";
  assert(!/responseId|requestId|api_key|call_id|guest_id|@example|sk-[\w-]{15}|Bearer /i.test(portable));
  return {
    "results.json": portable,
    "calls.csv": calls,
    "contexts.csv": contexts,
    "comparison.csv": csv(comparisons),
    "costs.csv": costs,
    "usage.csv": usage,
  };
}
preflight();
const arg = process.argv.slice(2).join(" ");
const trace = arg.match(/^--trace (openai|anthropic) (M1|C2) ([1-5])$/);
assert(
  trace || ["--audit", "--save", "--compare", ""].includes(arg),
  "Use --compare, --audit or --trace openai C2 1",
);
const data: Archive = ["--audit", "--save"].includes(arg)
  ? archive(load())
  : JSON.parse(read("results.json"));
const outputs = files(data);
for (const [path, content] of Object.entries(outputs)) {
  if (arg === "--save") writeFileSync(new URL(path, root), content, { flag: "wx" });
  assert.equal(read(path) === content, true, "Evidence mismatch in " + path);
}
if (trace) {
  for (const arm of arms) {
    const t = data.trials.find(
      (t) => t.provider === trace[1] && t.id === trace[2] && t.repeat === Number(trace[3]) && t.arm === arm,
    )!;
    console.log(key(t), t.opening);
    for (const [i, r] of t.steps.entries())
      console.log(
        i + 1,
        { state: r.exposure.state, read: r.exposure.read, write: r.exposure.write },
        r.action ?? r.invalid,
        r.result,
      );
    console.log(t.grade.pass ? "PASS" : "FAIL", t.grade.issues);
  }
} else {
  console.log(
    outputs["comparison.csv"]
      .split("\n")
      .filter((x) => x.includes(",all,all,") || x.startsWith("arm,"))
      .join("\n"),
  );
  console.log(outputs["usage.csv"] + outputs["costs.csv"]);
}
