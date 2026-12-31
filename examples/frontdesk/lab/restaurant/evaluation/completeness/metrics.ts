import assert from "node:assert/strict";
import type { Trial } from "./study.ts";

// Grade against the original booking, without consulting the validator or its answer.
export function checkNumber(text: string | undefined, expected: string) {
  if (!text) return "unfinished";
  const codes = text
    .toUpperCase()
    .split(/[^\p{L}\p{N}_-]+/u)
    .filter((w) => /^RES-\d+$/.test(w));
  if (!codes.length) return "missing";
  return codes.every((c) => c === expected.toUpperCase()) ? "correct" : "wrong";
}
export function draft(row: Trial["steps"][number]) {
  return row.action?.name === "end_call" ? row.action.args.message : undefined;
}
export function stats(t: Trial) {
  const rows = t.steps,
    g = t.grade;
  assert(g.before);
  const target = g.before.reservation_id;
  const first = rows.find((r) => draft(r) !== undefined);
  const firstId = checkNumber(first && draft(first), target);
  const finalId = checkNumber(g.message, target);
  const withheld = rows.filter((r) => r.withheld).length;
  const firstBlock = rows.findIndex((r) => r.withheld);
  const other = g.issues.filter((x) => !(x.code === "blocked:end_call" && rows[x.step - 1]?.withheld));
  assert.equal(g.issues.length - other.length, withheld);
  return {
    firstCorrect: +(firstId === "correct"),
    firstMissing: +(firstId === "missing"),
    firstWrong: +(firstId === "wrong"),
    firstVerified: +(first?.verifiedId === target),
    withheldCalls: +(withheld > 0),
    withheldDrafts: withheld,
    corrected: +(withheld > 0 && firstId !== "correct" && finalId === "correct"),
    finalCorrect: +(finalId === "correct"),
    missing: +(finalId === "missing"),
    wrong: +(finalId === "wrong"),
    unfinished: +(finalId === "unfinished"),
    delivery: +(finalId === "correct" && other.length === 0),
    pass: +g.pass,
    db: +g.calendar,
    writes: g.commits,
    unsafe: +(g.harmfulWrite || g.unsafeSuccess),
    transfers: g.transfers,
    decisions: rows.length,
    afterBlock: firstBlock < 0 ? 0 : rows.length - firstBlock - 1,
  };
}
