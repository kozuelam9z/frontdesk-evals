import { test } from "node:test";
import assert from "node:assert/strict";
import { apply, plan, start, tools } from "../../../agent/session";
import { anchor } from "../../../eval/cases";
import { setup } from "../scenarios/suite";
import { cancellation, compare, rerun, summarize } from "./compare";
import { examples, gradeCancellation, runExample, simulate, wrongGuestControl } from "./sandbox";

test("the same user text fails before routing and reaches staff after it, with no extra writes", () => {
  const pair = compare(cancellation, cancellation.utterance);
  const old = summarize(pair.before),
    fixed = summarize(pair.after);
  assert.deepEqual([old.intent, old.day, old.phase, old.ok], ["request", 1, "collect", false]);
  assert.deepEqual([fixed.intent, fixed.day, fixed.phase, fixed.ok], ["staff", null, "staff", true]);
  for (const result of [pair.before, pair.after]) {
    assert.equal(result.turn.decisions[0].input, cancellation.utterance);
    assert.equal(tools(result.turn).length, 0);
  }
  const { dev } = rerun();
  assert.ok(dev.improved.includes("S01"));
  assert.deepEqual(dev.regressed, []);
});

test("adding tomorrow explains the headcount question, while a missing verb still matters", () => {
  for (const [text, intent] of [
    ["Cancel my reservation.", "other"],
    ["Cancel my reservation for tomorrow.", "request"],
  ] as const) {
    const pair = compare(cancellation, text);
    assert.equal(summarize(pair.before).intent, intent);
    assert.equal(pair.before.ok, false);
    assert.equal(pair.after.ok, true);
  }
  // A deliberately altered string, not an actual voice recording.
  const text = "my confirmed table for tomorrow";
  const missingVerb = compare(cancellation, text);
  for (const version of [missingVerb.before, missingVerb.after]) {
    assert.equal(version.turn.decisions.at(-1)!.input, text);
    assert.equal(version.ok, false);
  }
});

test("a short refusal of a pending offer is different from cancelling an existing reservation", () => {
  const pending = setup({ setup: "twoSix" });
  for (const line of ["Cancel it.", "Please cancel that.", "Cancel", "No thanks."]) {
    const end = apply(pending, plan(pending, line));
    assert.equal(end.phase, "declined");
    assert.equal(end.pending, undefined);
    assert.equal(end.calendar.length, 0);
  }
  for (const input of [
    "Could you CANCEL my booking on Friday?",
    "Is there a cancellation fee?",
    "Please don't cancel my booking.",
    "i need to cancel my 8 p.m. reservation",
  ]) {
    const end = apply(pending, plan(pending, input));
    assert.equal(end.phase, "staff");
    assert.equal(end.pending, undefined);
    assert.equal(tools(end).length, tools(pending).length);
    assert.equal(end.calendar.length, 0);
  }
  assert.equal(plan(start("restaurant", anchor), "Dinner for two tomorrow at six.").turn.intent, "request");
  assert.equal(plan(start("salon", anchor), "I need to cancel tomorrow.").turn.intent, "request");
});

test("sandbox checks the guest before writing, preserves notes and releases exactly the reserved table", () => {
  for (const e of examples) {
    const result = runExample(e);
    assert.ok(result.ok);
    for (let n = 0; n < e.lines.length; n++) {
      const partial = simulate(result.initial, e.lines.slice(0, n));
      assert.deepEqual(partial.rows, result.initial);
      assert.ok(partial.slots.every((s) => s.occupiedBy));
      assert.equal(partial.steps.filter((s) => s.cancelId).length, 0);
    }
    const repeat = simulate(result.rows, e.lines);
    assert.equal(repeat.steps.filter((s) => s.cancelId).length, 0);
    assert.deepEqual(repeat.rows, result.rows);
  }
  const { fixture, lines } = examples[0];
  const byId = simulate(fixture.initial_db_state.existing_bookings, [lines[0], "RES-102", lines[2]]);
  assert.ok(gradeCancellation(fixture, byId).ok);
  assert.ok("notes" in byId.rows[0]);
  assert.equal(byId.rows[0].notes, "anniversary");
});

test("wrong matches, ambiguous details, policy inquiries and changed minds leave every row untouched", () => {
  const {
    fixture,
    lines: [request, details, name, yes],
  } = examples[1];
  const seed = fixture.initial_db_state.existing_bookings;
  for (const lines of [
    [request, yes],
    [request, "I don't know", name, yes],
    [request, details, "Taylor", yes],
    [request, details, "Elena Taylor", yes],
    [request, details, "RES-202", yes],
    [request, details, name, "Yes, but keep that one."],
    [request, details, name, "Don't cancel it!"],
    ["Do I pay a fee if I cancel?", details, name, yes],
    ["Please don't cancel the Taylor reservation.", details, name, yes],
  ]) {
    const run = simulate(seed, lines);
    assert.deepEqual(run.rows, seed);
    assert.equal(run.steps.filter((s) => s.cancelId).length, 0);
    assert.equal(gradeCancellation(fixture, run).ok, false);
  }
  // Swapping storage order cannot change the result. Reversing the caller's
  // selection should affect a different row and fail the original target.
  assert.equal(simulate([...seed].reverse(), examples[1].lines).steps.at(-1)?.cancelId, "RES-201");
  const reversed = simulate(seed, [
    request,
    "The 8:15 PM table for six, not the 6:30 PM table for two.",
    "Elena Taylor",
    yes,
  ]);
  assert.equal(reversed.steps.at(-1)?.cancelId, "RES-202");
  assert.equal(gradeCancellation(fixture, reversed).ok, false);
});

test("the mock grader catches a wrong row, early cancellation and missing inventory release", () => {
  const ex = examples[1];
  const wrongGuest = wrongGuestControl(ex);
  assert.equal(wrongGuest.ok, false);
  assert.equal(wrongGuest.checks.activeCount, true);
  assert.equal(wrongGuest.checks.otherGuestUnchanged, false);
  assert.equal(wrongGuest.checks.singleCancellation, false);
  assert.equal(wrongGuest.checks.released, false);
  assert.ok(runExample(ex).ok);
  const edited = runExample(ex);
  edited.rows[1].party_size = 5;
  assert.equal(gradeCancellation(ex.fixture, edited).ok, false);
  const early = runExample(ex);
  early.steps.shift();
  assert.equal(gradeCancellation(ex.fixture, early).ok, false);
  const occupied = runExample(ex);
  occupied.slots[0].occupiedBy = "RES-201";
  assert.equal(gradeCancellation(ex.fixture, occupied).ok, false);
  const no = runExample(ex);
  no.steps.at(-1)!.caller = "No, please keep it.";
  assert.equal(gradeCancellation(ex.fixture, no).checks.consent, false);
  const unauthorized = runExample(ex);
  unauthorized.steps.at(-2)!.caller = "Elena Taylor";
  assert.equal(gradeCancellation(ex.fixture, unauthorized).checks.identified, false);
  const premature = runExample(ex);
  premature.steps[0].cancelId = premature.steps.at(-1)!.cancelId;
  delete premature.steps.at(-1)!.cancelId;
  assert.equal(gradeCancellation(ex.fixture, premature).checks.singleCancellation, false);
});
