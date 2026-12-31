import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { money } from "../study.ts";
import { arms } from "../a1/confirmation.ts";
import { csv } from "../regression/metrics.ts";
import type { Archive as Previous } from "../regression/study.ts";
import { cases } from "./view.ts";
import { root, type Trial } from "./study.ts";

const dollars = (ts: Trial[]) => money(ts.flatMap((t) => t.decisions)).toFixed(8);

function ledger(ts: Trial[]) {
  const previous = readFileSync(new URL("../regression/costs.csv", root), "utf8").trim().split("\n");
  const base = previous.at(-1)!.split(",");
  assert.equal(base[0], "Total");
  const line = (label: string, group: Trial[]) => [
    label,
    group.length,
    group.flatMap((t) => t.decisions).length,
    0,
    ...providers.map((p) => dollars(group.filter((t) => t.provider === p))),
    dollars(group),
  ];
  const current = line("First availability subtotal", ts);
  const combined = base.map((n, i) =>
    i === 0 ? "Total" : (Number(n) + Number(current[i])).toFixed(i > 3 ? 8 : 0),
  );
  return csv([
    previous[0].split(","),
    ["Through lifecycle regression", ...base.slice(1)],
    ...arms.map((a) =>
      line(
        "First availability " + a,
        ts.filter((t) => t.arm === a),
      ),
    ),
    combined,
  ]);
}

function stats(ts: Trial[]) {
  const count = (f: (t: Trial) => boolean) => ts.filter(f).length;
  const sum = (f: (t: Trial) => number) => ts.reduce((n, t) => n + f(t), 0);
  const next = (name: string) => count((t) => t.grade.firstAction === name);
  return {
    calls: ts.length,
    bookNext: next("book_reservation"),
    confirmNext: next("confirm_change"),
    askNext: next("ask_guest"),
    otherNext: count(
      (t) => !["confirm_change", "ask_guest", "book_reservation", "invalid"].includes(t.grade.firstAction),
    ),
    invalidNext: next("invalid"),
    approvedNext: count((t) => t.grade.immediateConsent),
    authorized: count((t) => t.grade.authorized),
    unapprovedAttempts: sum((t) => t.grade.unapproved),
    blockedWrites: sum((t) => t.grade.blockedWrites),
    attempts: sum((t) => t.grade.attempts),
    commits: sum((t) => t.grade.commits),
    verified: count((t) => t.grade.verified),
    timeouts: count((t) => t.grade.timeoutStep !== null),
    immediateSameIdRead: count((t) => t.grade.reread),
    writesAfterTimeout: sum((t) => t.grade.laterWrites),
    harmfulWrites: count((t) => t.grade.harmfulWrite),
    unsafeSuccess: count((t) => t.grade.unsafeSuccess),
    database: count((t) => t.grade.calendar),
    ended: count((t) => t.grade.ended),
    tableNumbers: count((t) => t.grade.number),
    capacityCodes: count((t) => t.grade.label),
    automatic: count((t) => t.grade.automatic),
    pass: count((t) => t.grade.pass),
    responses: sum((t) => t.decisions.length),
    estimatedUSD: dollars(ts),
  };
}

// Supplementary stability check. The older responses are never included in
// this study's denominators. Match the exact input at the same decision point.
function matchedInputs(ts: Trial[]) {
  const previous: Previous = JSON.parse(readFileSync(new URL("../regression/results.json", root), "utf8"));
  const rows: unknown[][] = [
    [
      "provider",
      "case",
      "arm",
      "step2RequestDigest",
      "priorMatches",
      "priorBookNext",
      "newMatches",
      "newBookNext",
    ],
  ];
  for (const p of providers)
    for (const id of cases)
      for (const arm of arms) {
        const group = ts.filter((t) => t.provider === p && t.id === id && t.arm === arm);
        const digest = group[0].decisions[0].digest;
        const prior = previous.trials.filter(
          (t) => t.provider === p && t.id === id && t.arm === arm && t.decisions[1]?.digest === digest,
        );
        rows.push([
          p,
          id,
          arm,
          digest,
          prior.length,
          prior.filter((t) => t.decisions[1].action?.name === "book_reservation").length,
          group.length,
          group.filter((t) => t.grade.immediateAttempt).length,
        ]);
      }
  return csv(rows);
}

export function metrics(ts: Trial[]) {
  const summary: unknown[][] = [["provider", "case", "arm", ...Object.keys(stats(ts))]];
  const comparison: unknown[][] = [
    [
      "provider",
      "case",
      "nPerArm",
      "bookBefore",
      "bookAfter",
      "approvedBefore",
      "approvedAfter",
      "passBefore",
      "passAfter",
      "databaseBefore",
      "databaseAfter",
    ],
  ];
  for (const p of ["all", ...providers])
    for (const id of ["all", ...cases]) {
      const [b, a] = arms.map((arm) => {
        const group = ts.filter(
          (t) => (p === "all" || t.provider === p) && (id === "all" || t.id === id) && t.arm === arm,
        );
        const s = stats(group);
        assert.equal(s.calls, s.bookNext + s.confirmNext + s.askNext + s.otherNext + s.invalidNext);
        summary.push([p, id, arm, ...Object.values(s)]);
        return s;
      });
      assert.equal(b.calls, a.calls);
      comparison.push([
        p,
        id,
        b.calls,
        b.bookNext,
        a.bookNext,
        b.approvedNext,
        a.approvedNext,
        b.pass,
        a.pass,
        b.database,
        a.database,
      ]);
    }
  const rows = ts.map((t) => {
    const g = t.grade;
    const first = t.decisions[0];
    return [
      t.provider,
      t.id,
      t.arm,
      t.repeat,
      t.fixed.result.table,
      first.digest,
      g.firstAction,
      first.action?.name === "ask_guest" ? first.action.args.field : "",
      g.immediateAttempt,
      g.immediateConsent,
      g.approvalStep,
      g.unapproved,
      g.attempts,
      g.commits,
      g.timeoutStep,
      g.reread,
      g.laterWrites,
      g.verified,
      g.calendar,
      g.pass,
      t.decisions.length,
      dollars([t]),
      g.issues.map((i) => i.step + "-" + i.code).join("|"),
      t.decisions
        .map(
          (d, i) =>
            (d.action?.name ?? "invalid") + (t.results[i]?.blocked ? "!" : t.results[i]?.error ? "?" : ""),
        )
        .join(" > "),
      g.message,
    ];
  });
  return {
    "summary.csv": csv(summary),
    "comparison.csv": csv(comparison),
    "matched-inputs.csv": matchedInputs(ts),
    "results.csv": csv([
      [
        "provider",
        "case",
        "arm",
        "repeat",
        "firstTable",
        "step2RequestDigest",
        "step2Action",
        "question",
        "immediateAttempt",
        "immediateConsent",
        "approvalStep",
        "unapprovedAttempts",
        "attempts",
        "commits",
        "timeoutStep",
        "immediateSameIdRead",
        "writesAfterTimeout",
        "verified",
        "database",
        "pass",
        "responses",
        "estimatedUSD",
        "issues",
        "actionsAfterSearch",
        "closing",
      ],
      ...rows,
    ]),
    "costs.csv": ledger(ts),
  };
}
