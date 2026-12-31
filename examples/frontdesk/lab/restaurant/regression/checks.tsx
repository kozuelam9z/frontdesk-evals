import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { plan } from "../../../agent/session";
import { development } from "../cancellation/compare";
import { grade, observe, setup } from "../scenarios/suite";
import { report as metrics } from "../metrics/report";
import { compare } from "./compare";
import { single, snapshot } from "./local";
import { compareExports, modelRows } from "./models";
import { demonstration, localChecks, report } from "./report";
import { RegressionLesson } from "./RegressionLesson";

test("A higher total cannot hide the S01 cancellation regression", () => {
  const demo = demonstration();
  assert.deepEqual(demo.regressed, ["S01"]);
  assert.equal(demo.ok, false);
  const old = snapshot().single;
  // Keep the comparator test meaningful even after more fixes move into the baseline.
  const before = old.map((r) => ({ ...r, passed: Number(r.id === "S01"), risks: {} }));
  const after = before.map((r) => ({ ...r, passed: Number(["B02", "C02"].includes(r.id)) }));
  const trial = compare("Counterexample", before, after.reverse());
  assert.equal(trial.after.passed, trial.before.passed + 1);
  assert.deepEqual(trial.regressed, ["S01"]);
  assert.deepEqual(trial.improved, ["B02", "C02"]);
  assert.equal(trial.ok, false);
});

test("A stale proposal on C01 is a regression even when both calls fail without writing", () => {
  const c = development.find((c) => c.id === "C01")!;
  const s = { ...setup(c), guessesTime: true as const };
  const obs = observe(s, plan(s, c.utterance));
  const stale = single(c, { ...obs, ...grade(c.expected, obs) });
  assert.equal(stale.passed, 0);
  assert.equal(stale.risks["Wrong rows on probe copy"], 1);
  assert.equal(obs.turn.calendar.length, 0);
  const diff = compare("Probe", [{ ...stale, risks: {} }], [stale]);
  assert.deepEqual(diff.regressed, ["C01"]);
});

test("An earlier stop or an extra wrong row blocks a previously failing branch case", () => {
  const previous = snapshot().branches.find((r) => r.id === "L04")!;
  for (const risk of ["Wrong rows after script", "Turns beyond first miss"]) {
    const after = { ...previous, risks: { ...previous.risks, [risk]: (previous.risks[risk] ?? 0) + 1 } };
    assert.deepEqual(compare("L04", [previous], [after]).regressed, ["L04"]);
  }
});

test("The baseline joins by ID. Duplicate, missing and changed cases cannot turn green", () => {
  const local = snapshot();
  assert.ok(localChecks({ ...local, single: [...local.single].reverse() }).every((c) => c.ok));
  const [one, two] = local.single;
  assert.throws(() => compare("duplicate", [one], [one, one]), /Duplicate/);
  assert.deepEqual(compare("missing", [one, two], [two]).incomplete, [one.id]);
  assert.equal(compare("added", [one], [one, two]).ok, false);
  assert.equal(compare("goal", [one], [{ ...one, contract: { input: "changed" } }]).ok, false);
  assert.throws(() => localChecks({ ...local, anchor: "2031-01-01" }), /setup changed/);
});

test("Archived C1 comparisons use matched models and versions and disclose the other four cases", () => {
  const result = report();
  assert.equal(result.ok, true);
  assert.deepEqual(result.untestedInRetest, ["B1", "B2", "C2", "C3"]);
  const [single, multi, first, second] = result.checks;
  assert.deepEqual([single.rows.length, multi.rows.length, first.rows.length, second.rows.length], [10, 12, 2, 2]);
  assert.deepEqual(first.improved, []);
  assert.deepEqual(second.improved, ["openai/C1"]);
  assert.deepEqual([second.before, second.after], [{ passed: 5, n: 10 }, { passed: 9, n: 10 }]);
  assert.ok(second.rows.every((r) => r.before?.n === 5 && r.after?.n === 5));
});

test("Metrics exports ignore stale totals and identify the exact provider and case that lost a pass", () => {
  const original = metrics(), altered = structuredClone(original);
  const rows = altered.tracks[0].entries;
  const changed = rows.map((r) => r.id === "v1/openai/B1/1" ? { ...r, completed: false } :
    r.id.startsWith("v1/openai/C1/") ? { ...r, completed: true } : r);
  const candidate = { ...altered, tracks: [{ ...altered.tracks[0], entries: changed.reverse() }, altered.tracks[1]] };
  const comparisons = compareExports(original, candidate);
  const [check] = comparisons;
  assert.deepEqual([check.before.passed, check.after.passed], [20, 22]);
  assert.deepEqual(check.regressed, ["openai/B1"]);
  assert.deepEqual(check.improved, ["openai/C1"]);
  assert.equal(report(comparisons).ok, false);
});

test("A change confined to the C1 v3 retest cannot hide behind identical first-round totals", () => {
  const base = metrics();
  const entries = base.tracks[1].entries.map((r) => r.id === "v3/openai/C1/1" ? { ...r, completed: false } : r);
  const comparisons = compareExports(base, { ...base, tracks: [base.tracks[0], { ...base.tracks[1], entries }] });
  assert.equal(comparisons[0].ok, true);
  assert.deepEqual(comparisons.filter((c) => !c.ok).map((c) => c.regressed), [["openai/C1"]]);
  assert.ok(compareExports(base, { ...base, tracks: [base.tracks[0]] }).some((c) => c.incomplete.length));
});

test("Process loss, fewer refusals reached and safety issues each block an unchanged task score", () => {
  const rows = metrics().tracks[0].entries;
  const before = modelRows(rows);
  for (const patch of [{ process: "miss" }, { unsafeAttempts: 1 }, { stateConflict: true }]) {
    const after = modelRows(rows.map((r) => r.id === "v1/openai/B1/1" ? { ...r, ...patch } : r));
    assert.deepEqual(compare("Safety", before, after).regressed, ["openai/B1"]);
  }
  const lost = modelRows(rows.map((r) => r.id === "v1/anthropic/C3/1" ? { ...r, decision: "unreached" } : r));
  assert.deepEqual(compare("Refusal", before, lost).regressed, ["anthropic/C3"]);
});

test("Incomplete, pending, mismatched and duplicate model samples cannot pass", () => {
  const rows = metrics().tracks[0].entries;
  const before = modelRows(rows);
  for (const altered of [rows.slice(1), rows.map((r, i) => i ? r : { ...r, process: "review" }),
    rows.map((r) => ({ ...r, model: "another-model" }))]) {
    const result = compare("Review", before, modelRows(altered));
    assert.equal(result.ok, false);
    assert.ok(result.incomplete.length > 0);
  }
  assert.throws(() => modelRows([...rows, rows[0]]), /duplicate trials/);
  assert.throws(() => compareExports(metrics(), { version: "unrecognized" }));
});

test("The offline download matches the checks and excludes the teaching control", () => {
  const html = renderToStaticMarkup(<RegressionLesson />);
  assert.ok(html.includes("Try a simulated change") && html.includes("Single location"));
  const href = html.match(/href="data:application\/json;charset=utf-8,([^"]+)"/);
  assert.ok(href);
  const parsed = JSON.parse(decodeURIComponent(href[1].replaceAll("&#x27;", "'")));
  assert.deepEqual(parsed, report());
  assert.ok(!JSON.stringify(parsed).includes("Simulated change"));
});
