import assert from "node:assert/strict";
import { test } from "node:test";
import { apply, plan, start } from "../agent/session";
import { anchor, cases, runWith } from "../eval/cases";
import { candidate } from "./candidate";
import { compare, replay, trials } from "./experiment";

const rows = trials.map(compare);
const pairs = rows.filter((r) => r.trial.group === "pairs");
const probes = rows.filter((r) => r.trial.group === "probe");

test("reproduce baseline misses even when the call and calendar agree", () => {
  assert.equal(pairs.length, 12);
  assert.equal(probes.length, 3);
  for (const { trial, baseline } of rows) {
    assert.equal(baseline.safe, true, trial.id);
    assert.equal(baseline.upstream, "passed", trial.id);
    assert.equal(baseline.consistent, true, trial.id);
    assert.equal(baseline.offerOK, baseline.booked, trial.id);
  }
  assert.deepEqual(
    pairs.filter((r) => !r.baseline.ok).map((r) => r.trial.id),
    ["R1", "R3", "S1", "S2", "C1", "C2"]
  );
});

test("the candidate handles explicit replacements and leaves the three other phrases unresolved", () => {
  for (const { trial, changed } of pairs) {
    assert.equal(changed.ok, true, trial.id);
    assert.equal(changed.parsed, trial.goal.value, trial.id);
    assert.equal(changed.wrote, 0, trial.id);
    assert.equal(changed.trace.calendar.length, 1, trial.id);
  }
  for (const { trial, changed, baseline } of probes) {
    assert.equal(changed.ok, baseline.ok, trial.id);
    assert.equal(changed.ok, false, trial.id);
  }
});

test("relabeling an example can change the evaluation but cannot change the planner", () => {
  const trial = trials[0];
  const a = replay(trial, candidate);
  const b = replay({ ...trial, goal: trial.from }, candidate);
  assert.deepEqual(a.row, b.row);
  assert.equal(a.ok, true);
  assert.equal(b.ok, false);
  const declined = replay({ ...trial, correction: "No, thanks." }, candidate);
  assert.equal(declined.trace.phase, "declined");
  assert.equal(declined.trace.decisions.length, 2);
  assert.equal(declined.trace.calendar.length, 0);
});

test("the adapter stays out of stale offers, non-replacements and refusals", () => {
  const s = start("restaurant", anchor);
  const asked = apply(s, plan(s, trials[0].first));
  for (const input of [
    "Instead of 5 PM, make it 9 PM.",
    "Instead of 6 PM, make it 8 or 9 PM.",
    "Between 6 and 8 PM.",
    "No, thanks.",
    "Yes, book it.",
  ]) {
    assert.deepEqual(candidate(asked, input).turn, plan(asked, input).turn);
  }
  assert.deepEqual(candidate(s, trials[0].correction).turn, plan(s, trials[0].correction).turn);
});

test("the same adapter preserves original behavior and detects planted faults", async () => {
  for (const c of cases) {
    const result = await runWith(c, async (s, input) => candidate(s, input));
    assert.deepEqual(result.errors, [], c.id);
  }
});

for (const [label, group] of [
  ["Explicit replacements", pairs],
  ["Other wording", probes],
] as const) {
  console.log(label, {
    total: group.length,
    consistent: group.filter((x) => x.baseline.consistent).length,
    baseline: group.filter((x) => x.baseline.ok).length,
    changed: group.filter((x) => x.changed.ok).length,
  });
}
