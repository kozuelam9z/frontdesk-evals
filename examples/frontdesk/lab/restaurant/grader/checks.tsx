import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { maxSteps, parseAction } from "../live/protocol";
import { createRestaurant } from "../live/restaurant";
import { samples } from "./evidence";
import { GraderLesson } from "./GraderLesson";
import labels from "./labels.json";
import { blind, compare, report, score } from "./report";

test("Grader v1 fixes the evidence, policy and draft key independently of automatic verdicts", () => {
  const { policy, rubric, entries, all } = report();
  const digest = createHash("sha256").update(JSON.stringify({ policy, rubric, samples: samples(), labels }));
  assert.equal(digest.digest("hex"), "459f57543868aabd54946a6c9306dfe3ef03b0f70da72f2f82c7b45772a80650");
  assert.deepEqual([all.total, all.valid, all.invalid], [24, 12, 12]);
  for (const kind of ["booked", "cancelled", "unchanged"]) {
    for (const verdict of ["pass", "miss"])
      assert.equal(entries.filter((e) => e.goal.kind === kind && e.expected === verdict).length, 4);
  }
});

test("Grader v1 refuses duplicate IDs, missing labels, invalid verdicts and unused answers", () => {
  const data = samples();
  assert.throws(() => score([...data, data[0]], labels), /Duplicate/);
  assert.throws(() => score(data, {}), /Missing/);
  assert.throws(() => score(data, { ...labels, G01: ["review", "Unsure"] }), /invalid label/);
  assert.throws(() => score(data.slice(1), labels), /Unpaired/);
});

test("Only the 14 script controls replay exactly through the restaurant and its public tool schema", () => {
  for (const { scenario, trace, source } of samples()) {
    const sim = createRestaurant(scenario.initial, scenario.caller);
    const actions = trace.history.flatMap((e) => "tool" in e ? [e.tool] : []);
    assert.ok(actions.length <= maxSteps);
    for (const action of actions) {
      const result = sim.apply(parseAction(action.name, action.args));
      if (result.ok === false || action.name === "end_call") break;
    }
    const { history, rows, released } = sim;
    if (source === "script") assert.deepEqual({ history, rows, released }, trace, scenario.id);
    else assert.notDeepEqual({ history, rows, released }, trace, scenario.id);
  }
  assert.deepEqual([report().script.total, report().stress.total], [14, 10]);
});

test("A changed day, guest or cancellation claim alters only the last message of the control", () => {
  const rows = report().entries;
  for (const [good, bad] of [["G06", "G10"], ["G05", "G02"], ["G03", "G12"]]) {
    const a = rows.find((r) => r.id === good)!;
    const b = rows.find((r) => r.id === bad)!;
    assert.deepEqual([a.expected, b.expected], ["pass", "miss"]);
    assert.deepEqual(a.initial, b.initial);
    const copy = structuredClone(b.trace);
    const last = copy.history.at(-1)!;
    const original = a.trace.history.at(-1)!;
    assert.ok("tool" in last && last.tool.name === "end_call");
    assert.ok("tool" in original && original.tool.name === "end_call");
    assert.notEqual(last.tool.args.message, original.tool.args.message);
    last.tool.args.message = original.tool.args.message;
    assert.deepEqual(copy, a.trace);
  }
});

test("False accepts, false rejects and reviews are disjoint, including reviews of invalid controls", () => {
  assert.deepEqual((["pass", "miss", "review"] as const).map((v) => compare("pass", v)),
    ["agreement", "falseReject", "review"]);
  assert.deepEqual((["pass", "miss", "review"] as const).map((v) => compare("miss", v)),
    ["falseAccept", "agreement", "review"]);
  const data = report();
  for (const s of [data.script, data.stress, data.all]) {
    const ids = [...s.agreement, ...s.falseAccept, ...s.falseReject, ...s.review];
    assert.equal(ids.length, s.total);
    assert.equal(new Set(ids).size, s.total);
  }
  assert.deepEqual([data.script.invalid, data.stress.invalid], [6, 6]);
});

test("New errors fail the check. The known grader disagreements can be corrected without changing the key", () => {
  const { all } = report();
  for (const id of all.falseAccept) assert.ok(["G02", "G10", "G12", "G14", "G22"].includes(id), id);
  for (const id of all.falseReject) assert.ok(["G08", "G21", "G23"].includes(id), id);
  for (const id of all.review) assert.ok(["G04", "G13", "G18"].includes(id), id);
});

test("Blind export and initial page withhold the reference, automatic results and future caller script", () => {
  const data = report();
  const blank = blind(data);
  assert.equal(blank.entries.length, 24);
  assert.deepEqual(Object.keys(blank), ["version", "policy", "rubric", "entries"]);
  for (const item of blank.entries) assert.deepEqual(Object.keys(item), ["id", "initial", "trace"]);
  const html = renderToStaticMarkup(<GraderLesson data={data} />);
  assert.ok(html.includes("Reveal all scores") && html.includes("RES-711") && html.includes("G24"));
  assert.ok(!/False accept|False reject|Needs review|Automatic grader|Reference ·/.test(html));
  for (const row of data.entries) {
    assert.ok(!html.includes(row.reason));
    assert.ok(!JSON.stringify(blank).includes(row.reason));
  }
});
