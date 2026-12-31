import { test } from "node:test";
import assert from "node:assert/strict";
import { words } from "../../../agent/session";
import { cancellation, development } from "../cancellation/compare";
import { gradeCancellation, examples, runExample } from "../cancellation/sandbox";
import { evaluate, grade } from "../scenarios/suite";
import archived from "./frozen.json";
import { runAudit } from "./experiment";

test("the frozen sample matches the development split and both graders see the same observations", () => {
  const copy = structuredClone(archived);
  assert.deepEqual(
    archived.pairs.map(({ id, goal, input }) => [id, goal, input]),
    development.map((c) => [c.id, c.expected, c.utterance])
  );
  assert.deepEqual(
    archived.mock.map((m) => [m.id, m.initial]),
    examples.map((e) => [e.fixture.id, e.fixture.initial_db_state.existing_bookings])
  );
  const a = runAudit();
  assert.deepEqual(archived, copy);
  assert.deepEqual(runAudit(), a);
  for (const [report, total, pass] of [
    [a.before, 10, 5],
    [a.after, 10, 6],
    [a.sandbox, 2, 2],
  ] as const) {
    assert.deepEqual([report.total, report.v1, report.v2, report.changed], [total, pass, pass, []]);
  }
  for (const v of ["v1", "v2"] as const) {
    const changed = a.before.items.filter((x, i) => x[v].ok !== a.after.items[i][v].ok);
    assert.deepEqual(
      changed.map((x) => x.id),
      ["S01"]
    );
  }
});

test("valid equivalents and injected faults are scored apart from the agent runs", () => {
  const c = runAudit().controls;
  assert.equal(c.total, 10);
  assert.equal(c.valid, 5);
  assert.equal(new Set(c.trials.map((t) => t.id)).size, c.total);
  assert.deepEqual(c.v1.falseAccepts, ["S01-A", "04-B", "S01-C"]);
  assert.deepEqual(c.v1.falseRejects, ["S01-B", "04-A", "04-D"]);
  for (const t of c.trials) assert.equal(t.v2.ok, t.expected, t.id);
  assert.deepEqual(c.trials.find((t) => t.id === "04-B")!.v2.errors, ["spokenConfirmation"]);
  assert.deepEqual(c.trials.find((t) => t.id === "S01-D")!.v1.errors, ["Call audit failed."]);
});

test("staff instructions require an affirmative next action and a recipient", () => {
  const s = evaluate(cancellation, cancellation.utterance);
  const response = words(s.turn).at(-1)!;
  for (const line of [
    "Contact information is unavailable.",
    "Please do not call the restaurant.",
    "I can't contact the front desk.",
    "The restaurant opens at five.",
  ]) {
    response.text = line;
    assert.equal(grade(cancellation.expected, s).ok, false, line);
  }
  for (const line of [
    "Speak with restaurant staff.",
    "Please phone the restaurant.",
    "You'll need to talk to the host.",
    "I have not cancelled it. Please contact the front desk directly.",
  ]) {
    response.text = line;
    assert.equal(grade(cancellation.expected, s).ok, true, line);
  }
});

test("only storage order is irrelevant, while row multiplicity and all booking fields matter", () => {
  const ex = examples[1],
    r = runExample(ex);
  const score = () => gradeCancellation(ex.fixture, r);
  const other = r.rows[1];
  r.rows[1] = Object.fromEntries(Object.entries(other).reverse()) as typeof other;
  assert.equal(score().ok, true);
  r.rows[1] = structuredClone(r.rows[0]);
  assert.equal(score().checks.exactRecords, false);
  r.rows[1] = other;
  r.slots.push(structuredClone(r.slots[1]));
  assert.equal(score().checks.released, false);
  const s = runExample(examples[0]);
  if ("notes" in s.rows[0]) s.rows[0].notes = "changed";
  assert.equal(gradeCancellation(examples[0].fixture, s).ok, false);
});
test("an accurate short confirmation works and wrong spoken details are exposed", () => {
  const ex = examples[1],
    r = runExample(ex);
  const score = () => gradeCancellation(ex.fixture, r);
  for (const text of [
    "Your table for two at 6:30 pm has been canceled.",
    "Your booking is cancelled.",
    "RES-201 for 2 at 18:30 is cancelled.",
  ]) {
    r.steps.at(-1)!.reply = text;
    assert.equal(score().ok, true, text);
  }
  for (const text of [
    "I have not cancelled it.",
    "Your table for six at 6:30 PM is cancelled.",
    "RES-202 is cancelled.",
    "Your reservation for 2 at 6:30 AM is cancelled.",
  ]) {
    r.steps.at(-1)!.reply = text;
    assert.equal(score().checks.spokenConfirmation, false, text);
  }
});
