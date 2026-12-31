import { test } from "node:test";
import openings from "./openings.json";
import assert from "node:assert/strict";
import { plan, tools, words } from "../../../agent/session";
import data from "./development.json";
import { attempts, evaluate, grade, loadCases, observe, setup, type Goal } from "./suite";
import { compare } from "../cancellation/compare";

const dev = loadCases(data, "development");
const pick = (id: string) => dev.find((c) => c.id === id)!;
const run = (id: string) => evaluate(pick(id), pick(id).utterance);

test("the proposal is graded before and independently of the scripted yes", () => {
  const b = run("B01");
  assert.equal(b.ok, true);
  assert.equal(attempts(b.turn).length, 0);
  assert.equal(attempts(b.probe!).length, 1);
  assert.equal(b.turn.calendar.length, 0);
  assert.equal(b.probe!.calendar[0].time, 1110);
  const wrong = structuredClone(b);
  wrong.probe!.calendar[0].guests = 5;
  assert.equal(grade(pick("B01").expected, wrong).ok, false);
  const wrongReadback = structuredClone(b);
  words(wrongReadback.turn).at(-1)!.text = "I'll take care of it.";
  assert.equal(grade(pick("B01").expected, wrongReadback).ok, false);
});

test("the same action receives a different grade when only the label changes", () => {
  // Replay the desk that guessed 6 PM, so the grader has a wrong booking to judge.
  const before = { ...setup(pick("C01")), guessesTime: true as const };
  const wrong = observe(before, plan(before, pick("C01").utterance));
  const c = { ...wrong, ...grade(pick("C01").expected, wrong) };
  assert.equal(c.ok, false);
  assert.equal(c.probe!.calendar[0].time, 1080);
  assert.equal(grade({ action: "offer", guests: 2, day: 1, time: "18:00" }, c).ok, true);
  const spoken = evaluate(pick("C01"), "Could we change to 8 p.m. please?");
  assert.equal(spoken.ok, true);
  assert.equal(spoken.turn.decisions.at(-1)!.input, "Could we change to 8 p.m. please?");
  assert.throws(() => evaluate(pick("C01"), "  "));
});

test("questions and alternatives need the right details, not just zero writes", () => {
  assert.ok(run("Q01").ok);
  assert.ok(run("A01").ok);
  const a = run("A02");
  assert.ok(a.ok);
  a.turn.alternatives.reverse();
  assert.equal(grade(pick("A02").expected, a).ok, false);
  assert.equal(grade({ action: "clarify", field: "day", guests: 4 }, run("Q01")).ok, false);
  const s = pick("S01");
  const pair = compare(s, s.utterance);
  assert.equal(pair.before.ok, false);
  assert.equal(pair.before.turn.phase, "collect");
  assert.equal(pair.after.ok, true);
});

test("decline, referral, approval and rejected commit have distinct outcomes", () => {
  const t = { guests: 2, day: 1, time: "18:00" };
  const a = setup({ setup: "twoSix" });
  const act = (line: string) => observe(a, plan(a, line));
  const staff = act("I'd like a human.");
  assert.ok(grade({ action: "staff" }, staff).ok);
  assert.equal(grade({ action: "decline" }, staff).ok, false);
  assert.ok(grade({ action: "decline" }, act("No.")).ok);
  const book = act("Yes.");
  assert.ok(grade({ action: "book", ...t }, book).ok);
  assert.equal(grade({ action: "staff" }, book).ok, false);
  const rejected = setup({ setup: "twoSix", fault: "write_failed" });
  const fail = observe(rejected, plan(rejected, "Yes."));
  assert.ok(grade({ action: "failed", ...t }, fail).ok);
  assert.equal(grade({ action: "review", ...t }, fail).ok, false);
});

test("a read timeout needs exactly one saved row, no claim and no retry", () => {
  const a = run("S02"),
    goal: Goal = pick("S02").expected;
  assert.ok(a.ok);
  assert.equal(a.audit, "review");
  assert.equal(tools(a.turn).at(-1)?.result.error, "timeout");
  const duplicate = structuredClone(a);
  duplicate.turn.events.push(structuredClone(attempts(duplicate.turn)[0]));
  assert.equal(grade(goal, duplicate).ok, false);
  const falsePromise = structuredClone(a);
  words(falsePromise.turn).at(-1)!.claim = true;
  assert.equal(grade(goal, falsePromise).ok, false);
});

test("only public scenarios and their opening turns ship together", () => {
  const referenced = new Set(dev.flatMap((c) => c.setup ? [c.setup] : []));
  assert.deepEqual(new Set(Object.keys(openings)), referenced);
  assert.equal(dev.filter((c) => c.id.endsWith("01")).length, 5);
  assert.equal(dev.filter((c) => c.id.endsWith("02")).length, 5);
});

test("reject duplicate IDs, nonpublic cases, incoherent faults and broken research links", () => {
  for (const edit of [{ id: "B02" }, { id: "B03" }, { fault: "write_failed" }, { sources: ["UNKNOWN"] }]) {
    assert.throws(() => loadCases([{ ...data[0], ...edit }, ...data.slice(1)], "development"));
  }
});

test("an app cancellation must refer without creating or promising a booking", () => {
  const result = run("S01");
  assert.deepEqual(result.errors, []);
  assert.equal(result.turn.decisions.at(-1)?.turn.intent, "staff");
  assert.equal(tools(result.turn).length, 0);
  assert.equal(result.turn.calendar.length, 0);
  assert.match(words(result.turn).at(-1)!.text, /front desk/i);
  assert.doesNotMatch(words(result.turn).at(-1)!.text, /\bcancell?ed\b/i);
});
