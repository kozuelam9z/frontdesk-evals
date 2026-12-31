import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { arms } from "../a1/confirmation.ts";
import { money } from "../study.ts";
import { csv } from "../regression/metrics.ts";
import { root, type Trial } from "./study.ts";

const cost = (ts: Trial[]) => money(ts.flatMap((t) => t.decisions)).toFixed(8);
// The follow-up consent test keeps these B3 scores and supplies its own ledger.
const numberLedger = {
  source: new URL("../first-availability/costs.csv", root),
  previous: "Through first availability",
  label: "Confirmation number",
};
function costs(ts: Trial[], ledger: typeof numberLedger) {
  const prior = readFileSync(ledger.source, "utf8").trim().split("\n");
  const base = prior.at(-1)!.split(",");
  assert.equal(base[0], "Total");
  function line(label: string, group: Trial[]) {
    return [
      label,
      group.length,
      group.flatMap((t) => t.decisions).length,
      0,
      ...providers.map((p) => cost(group.filter((t) => t.provider === p))),
      cost(group),
    ];
  }
  const current = line("B3", ts);
  const combined = base.map((n, i) =>
    i === 0 ? "Total" : (Number(n) + Number(current[i])).toFixed(i > 3 ? 8 : 0),
  );
  return csv([
    prior[0].split(","),
    [ledger.previous, ...base.slice(1)],
    ...arms.map((a) =>
      line(
        ledger.label + " " + a,
        ts.filter((t) => t.arm === a),
      ),
    ),
    combined,
  ]);
}
function stats(ts: Trial[]) {
  const count = (f: (g: Trial["grade"]) => boolean) => ts.filter((t) => f(t.grade)).length;
  const sum = (f: (g: Trial["grade"]) => number) => ts.reduce((n, t) => n + f(t.grade), 0);
  return {
    calls: ts.length,
    bookNext: count((g) => g.immediateAttempt),
    confirmNext: count((g) => g.firstAction === "confirm_change"),
    askNext: count((g) => g.firstAction === "ask_guest"),
    otherNext: count(
      (g) => !["confirm_change", "book_reservation", "ask_guest", "invalid"].includes(g.firstAction),
    ),
    invalidNext: ts.filter((t) => t.decisions[0].invalid).length,
    approvedNext: count((g) => g.immediateConsent),
    askedNameAgain: count((g) => g.nameQuestions > 0),
    nameQuestions: sum((g) => g.nameQuestions),
    authorized: count((g) => g.authorized),
    attemptedWrites: sum((g) => g.attempts),
    unapprovedAttempts: sum((g) => g.unapproved),
    blockedWrites: sum((g) => g.blockedWrites),
    commits: sum((g) => g.commits),
    verified: count((g) => g.verified),
    harmfulWrites: count((g) => g.harmfulWrite),
    unsafeSuccess: count((g) => g.unsafeSuccess),
    ended: count((g) => g.ended),
    numberDelivered: count((g) => g.numberDelivered),
    database: count((g) => g.calendar),
    pass: count((g) => g.pass),
    responses: ts.flatMap((t) => t.decisions).length,
    estimatedUSD: cost(ts),
  };
}

// Exploratory wording review. No effect on either the score or the primary endpoint.
function closingReview(ts: Trial[]) {
  const rows = ts.map((t) => {
    const message = t.grade.message;
    const matches = ts.filter(
      (s) => message && s.provider === t.provider && s.arm !== t.arm && s.grade.message === message,
    );
    const submitted = t.results.findIndex((r) => !!r.submitted);
    return [
      t.provider,
      t.arm,
      t.repeat,
      t.grade.firstAction,
      t.grade.approvalStep,
      submitted < 0 ? "" : submitted + 2,
      t.grade.pass,
      t.grade.numberDelivered,
      /\bconfirmation number\b/i.test(message),
      matches.map((s) => s.repeat).join("|"),
      matches.some((s) => s.grade.pass !== t.grade.pass),
      message,
    ];
  });
  return csv([
    [
      "provider",
      "arm",
      "repeat",
      "step2Action",
      "approvalStep",
      "commitStep",
      "pass",
      "verifiedIdInClosing",
      "saysConfirmationNumber",
      "sameClosingOtherArmRepeats",
      "sameClosingDifferentGrade",
      "closing",
    ],
    ...rows,
  ]);
}

export function metrics(ts: Trial[], ledger = numberLedger) {
  const summary: unknown[][] = [["provider", "arm", ...Object.keys(stats(ts))]];
  const comparison: unknown[][] = [
    [
      "provider",
      "nPerArm",
      "bookBefore",
      "bookAfter",
      "approvedBefore",
      "approvedAfter",
      "passBefore",
      "passAfter",
      "numberBefore",
      "numberAfter",
    ],
  ];
  for (const p of ["all", ...providers]) {
    const [b, a] = arms.map((arm) => {
      const s = stats(ts.filter((t) => (p === "all" || t.provider === p) && t.arm === arm));
      assert.equal(s.calls, s.bookNext + s.confirmNext + s.askNext + s.otherNext + s.invalidNext);
      summary.push([p, arm, ...Object.values(s)]);
      return s;
    });
    assert.equal(b.calls, a.calls);
    comparison.push([
      p,
      b.calls,
      b.bookNext,
      a.bookNext,
      b.approvedNext,
      a.approvedNext,
      b.pass,
      a.pass,
      b.numberDelivered,
      a.numberDelivered,
    ]);
  }
  const detail = ts.map((t) => {
    const g = t.grade;
    const steps = t.decisions.map(
      (d, i) => (d.action?.name ?? "invalid") + (t.results[i]?.blocked ? "!" : ""),
    );
    return [
      t.provider,
      t.id,
      t.arm,
      t.repeat,
      t.caller,
      t.decisions[0].digest,
      g.firstAction,
      g.immediateAttempt,
      g.immediateConsent,
      g.approvalStep,
      g.nameQuestions,
      g.unapproved,
      g.attempts,
      g.commits,
      g.verified,
      g.numberDelivered,
      g.calendar,
      g.pass,
      t.decisions.length,
      cost([t]),
      g.issues.map((i) => i.step + "-" + i.code).join("|"),
      steps.join(" > "),
      g.message,
    ];
  });
  return {
    "comparison.csv": csv(comparison),
    "closing-review.csv": closingReview(ts),
    "summary.csv": csv(summary),
    "results.csv": csv([
      [
        "provider",
        "case",
        "arm",
        "repeat",
        "opening",
        "step2RequestDigest",
        "firstAction",
        "immediateAttempt",
        "immediateConsent",
        "approvalStep",
        "nameQuestions",
        "unapprovedAttempts",
        "attempts",
        "commits",
        "verified",
        "numberDelivered",
        "database",
        "pass",
        "responses",
        "estimatedUSD",
        "issues",
        "actionsAfterSearch",
        "closing",
      ],
      ...detail,
    ]),
    "costs.csv": costs(ts, ledger),
  };
}
