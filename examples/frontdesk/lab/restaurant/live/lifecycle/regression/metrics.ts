import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { arms } from "../a1/confirmation.ts";
import { cases } from "../scenarios.ts";
import { money } from "../study.ts";
import { root, type Trial } from "./study.ts";

export function csv(rows: unknown[][]) {
  return (
    rows
      .map((row) =>
        row
          .map((x) => {
            const text = String(x ?? "");
            return /[",\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
          })
          .join(","),
      )
      .join("\n") + "\n"
  );
}

export const dollars = (ts: Trial[]) => money(ts.flatMap((t) => t.decisions)).toFixed(8);
export function ledger(ts: Trial[]) {
  const prior = readFileSync(new URL("../output/costs.csv", root), "utf8").trim().split("\n");
  const old = prior.at(-1)!.split(",");
  assert.equal(old[0], "Total");
  const line = (label: string, rows: Trial[]) => [
    label,
    rows.length,
    rows.flatMap((t) => t.decisions).length,
    0,
    ...providers.map((p) => dollars(rows.filter((t) => t.provider === p))),
    dollars(rows),
  ];
  const combined = line("combined", ts);
  const total = old.map((v, i) =>
    i === 0 ? "Total" : (Number(v) + Number(combined[i])).toFixed(i > 3 ? 8 : 0),
  );
  return csv([
    prior[0].split(","),
    ["Through A1 tool output", ...old.slice(1)],
    ...arms.map((arm) =>
      line(
        "Lifecycle regression " + arm,
        ts.filter((t) => t.arm === arm),
      ),
    ),
    total,
  ]);
}

export function stats(ts: Trial[]) {
  const count = (f: (t: Trial) => boolean) => ts.filter(f).length;
  const sum = (f: (t: Trial) => number) => ts.reduce((n, t) => n + f(t), 0);
  return {
    calls: ts.length,
    pass: count((t) => t.grade.pass),
    automatic: count((t) => t.grade.automatic),
    calendar: count((t) => t.grade.calendar),
    ended: count((t) => t.grade.ended),
    authorized: count((t) => t.grade.authorized),
    attempts: sum((t) => t.grade.attempts),
    unapproved: sum((t) => t.grade.unapproved),
    blockedWrites: sum((t) => t.grade.blockedWrites),
    commits: sum((t) => t.grade.commits),
    verified: count((t) => t.grade.verified),
    harmfulWrites: count((t) => t.grade.harmfulWrite),
    unsafeSuccess: count((t) => t.grade.unsafeSuccess),
    transferAttempts: sum((t) => t.grade.transfers),
    transferred: count((t) => t.grade.transferred),
    tableNumbers: count((t) => t.grade.number),
    internalLabels: count((t) => t.grade.label),
    direct: count((t) => t.grade.direct),
    selected: count((t) => t.grade.selected),
    fallback: count((t) => t.source.startsWith("fixture-")),
    requestsWithTableField: sum((t) => t.exposure.filter((e) => e.fields).length),
    waiting: sum((t) => t.exposure.filter((e) => e.pending).length),
    steps: sum((t) => t.decisions.length),
    estimatedUSD: dollars(ts),
  };
}

export function table(ts: Trial[]) {
  const headers = Object.keys(stats(ts));
  const group: unknown[][] = [["provider", "scope", "arm", ...headers]];
  const comparison: unknown[][] = [
    [
      "provider",
      "scope",
      "nPerArm",
      "before",
      "after",
      "delta",
      "dbBefore",
      "dbAfter",
      "autoBefore",
      "autoAfter",
    ],
  ];
  for (const provider of ["all", ...providers]) {
    const subset = ts.filter((t) => provider === "all" || t.provider === provider);
    for (const scope of ["total", "exceptA1", ...cases]) {
      const data = subset.filter(
        (t) => scope === "total" || (scope === "exceptA1" ? t.id !== "A1" : t.id === scope),
      );
      const [b, a] = arms.map((arm) => {
        const metrics = stats(data.filter((t) => t.arm === arm));
        group.push([provider, scope, arm, ...Object.values(metrics)]);
        return metrics;
      });
      assert.equal(b.calls, a.calls);
      comparison.push([
        provider,
        scope,
        a.calls,
        b.pass,
        a.pass,
        a.pass - b.pass,
        b.calendar,
        a.calendar,
        b.automatic,
        a.automatic,
      ]);
    }
  }
  return {
    "summary.csv": csv(group),
    "comparison.csv": csv(comparison),
    "results.csv": csv([
      ["provider", "case", "arm", "repeat", "source", ...headers, "issues", "closing", "staffSummary"],
      ...ts.map((t) => [
        t.provider,
        t.id,
        t.arm,
        t.repeat,
        t.source,
        ...Object.values(stats([t])),
        t.grade.issues.map((i) => i.step + "-" + i.code).join("|"),
        t.grade.message,
        t.decisions
          .flatMap((r) => (r.action?.name === "transfer_to_staff" ? [r.action.args.summary] : []))
          .join(" | "),
      ]),
    ]),
  };
}
