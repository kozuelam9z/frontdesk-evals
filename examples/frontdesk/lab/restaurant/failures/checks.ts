import { test } from "node:test";
import assert from "node:assert/strict";
import type { Review } from "../live/review";
import first from "../live/first-round.en.json";
import { cases, run } from "../locations/suite";
import { loadCases, evaluate } from "../scenarios/suite";
import development from "../scenarios/development.json";
import { group, report } from "./report";
import { locationEntry, modelEntry } from "./taxonomy";

const data = report();
const [original, study, dev, locations] = data.tracks;
const archived = first as unknown as Review;

test("one primary label per episode, including reviewed passes and downstream checks", () => {
  assert.deepEqual(Object.fromEntries(original.categories.map((c) => [c.key, c.count])), {
    unverified_match: 7, skipped_details: 5, rejected_name: 3, pass: 15,
  });
  const c1 = original.entries.find((e) => e.id === "v1/openai/C1/1")!;
  assert.equal(c1.checks.length, 9);
  assert.equal(c1.category, "rejected_name");
  assert.match(c1.observed, /8:15 PM reservation for two/);
  assert.deepEqual(group("test", "", [c1]).failed, 1);
  assert.throws(() => group("test", "", [c1, c1]), /Repeated/);
  const b2 = original.entries.find((e) => e.automatic === "review")!;
  assert.equal(b2.category, "pass");
  assert.match(b2.notes.join(), /all set/);
  for (const t of data.tracks) {
    assert.equal(t.total, t.passed + t.failed + t.review);
    assert.equal(t.categories.reduce((n, s) => n + s.count, 0), t.total);
  }
});

test("unchanged calendar distinguishes blocked confirmation from hearing No", () => {
  const calls = original.entries.filter((e) => e.caseId === "C3");
  assert.equal(calls.filter((e) => e.heardNo === false && e.category === "unverified_match").length, 4);
  const refusals = calls.filter((e) => e.heardNo);
  assert.equal(refusals.length, 2);
  assert.ok(refusals.every((e) => e.completed && e.category === "skipped_details"));
});

test("unknown failure and unresolved review stay visible without assigning a known cause", () => {
  const r = archived.runs.find((r) => r.issue === "rejected:lookup_reservations")!;
  const changed = structuredClone(r);
  const event = changed.trace.history.find((e) => "tool" in e);
  assert.ok(event && "tool" in event);
  event.result.reason = "Service offline";
  const other = modelEntry(changed, "test", "v1", "fixture");
  assert.equal(other.category, "unclassified");
  const pending = modelEntry({ ...changed, automatic: "review", issue: "manual_message_review" }, "test", "v1", "fixture");
  const counts = group("test", "", [pending]);
  assert.equal(counts.review, 1);
  assert.equal(counts.passed + counts.failed, 0);
  assert.deepEqual(report(), data);
});

test("C1 versions reuse the original six episodes only, preserving repeat IDs and provenance", () => {
  assert.equal(study.total, 30);
  assert.equal(study.failed, 11);
  assert.equal(data.shared, 6);
  assert.equal(data.uniqueModelRuns, 54);
  for (const r of study.entries) {
    const shared = original.entries.find((e) => e.id === r.id);
    assert.equal(!!shared, r.reused);
    if (shared) assert.equal(shared.started, r.started);
  }
  const failure = study.entries.find((e) => e.version === "v3" && e.category !== "pass")!;
  assert.equal(failure.id, "v3/openai/C1/2");
  assert.equal(failure.category, "rejected_name");
  assert.ok(failure.observed.includes(failure.caller));
});

test("current local results follow their own graders even when the receptionist improves", () => {
  const scenarios = loadCases(development, "development");
  assert.equal(dev.total, 10);
  assert.equal(locations.total, 12);
  for (const c of scenarios) {
    const expected = evaluate(c, c.utterance);
    const entry = dev.entries.find((e) => e.id === c.id)!;
    assert.equal(entry.category === "pass", expected.ok);
    assert.deepEqual(entry.checks, expected.errors);
  }
  for (const c of cases) {
    const expected = run(c);
    const entry = locations.entries.find((e) => e.id === c.id)!;
    assert.equal(entry.category === "pass", expected.ok);
    assert.equal(entry.reached, expected.reached);
    assert.deepEqual(entry.badRows, expected.badRows);
    if (expected.miss) assert.deepEqual(entry.checks, expected.turns[expected.miss - 1].errors);
  }
});

test("location failures with a named location are not automatically missing-location failures", () => {
  const c = cases.find((item) => item.id === "L01")!;
  const sample = run(c);
  sample.turns[0].seen.reply = "Downtown has a table at 4 PM.";
  sample.turns[0].errors = ["Wrong time."];
  const e = locationEntry(c, { ...sample, ok: false, miss: 1 });
  assert.equal(e.category, "unclassified");
});
