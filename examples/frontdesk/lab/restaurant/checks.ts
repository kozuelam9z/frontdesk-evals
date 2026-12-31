import { test } from "node:test";
import "./scenarios/checks";
import "./locations/checks";
import "./cancellation/checks";
import "./audit/checks";
import "./live/checks";
import "./live/v4/checks";
import "./live/v5/checks";
import "./live/v5/view.checks";
import "./live/v6/checks";
import "./live/v6/replay.checks";
import "./live/v7/checks";
import "./live/v7/replay.checks";
import "./live/v8/checks";
import "./live/v9/checks";
import "./live/v10/checks";
import "./live/v10/evidence.checks";
import "./live/v11/checks";
import "./live/v11/evidence.checks";
import "./live/v8/replay.checks";
import "./failures/checks";
import "./grader/checks";
import "./metrics/checks";
import "./reliability/checks";
import "./regression/checks";
import "./guide.checks";
import assert from "node:assert/strict";
import { candidate } from "../candidate";
import { apply, plan, start } from "../../agent/session";
import { anchor, cases, runWith } from "../../eval/cases";
import { run, lessons, nextLesson, pair, spokenPlanner, warmup, warmupIndex } from "./pair";

const [r1, r2] = lessons;
const observed = {
  text: "730 p.m. works for me.",
  clipSeconds: 2.825,
  model: "small.en",
  engine: "test",
  asrMs: 0,
  language: "en",
  device: "cpu",
  beamSize: 5,
  temperature: 0,
  vad: true,
};

test("warmup starts R1, then all four human prompts cycle without the sample", () => {
  let i = warmupIndex;
  for (const id of ["R1", "R2", "R3", "R4", "R1"]) {
    i = nextLesson(i);
    assert.equal(lessons[i].id, id);
  }
});

test("R1 catches a wrong offer before a consistent wrong write", () => {
  const result = run(r1, r1.correction);
  assert.equal(result.parsed, 1080);
  assert.equal(result.wrote, 0);
  assert.equal(result.offerOK, false);
  assert.equal(result.consistent, true);
  assert.equal(result.row?.time, 1080);
  assert.equal(result.ok, false);
  assert.ok(run(r2, r2.correction).ok);
});

test("frozen ASR gets replayed unchanged, including missing punctuation", () => {
  const transcript = "Yes but instead of 6 p.m. make it 8 p.m.";
  const p = pair(r1, { ...observed, text: transcript }, "file");
  assert.equal(p.wer.edits, 0);
  assert.equal(
    pair(r1, { ...observed, text: "Yes but instead of 6p.m. make it 8PM." }, "file").wer.edits,
    0
  );
  assert.equal(p.original.voice.ok, false);
  assert.equal(run(r1, transcript, candidate).ok, false);
  assert.ok(p.revised.voice.ok);
  for (const a of [p.original, p.revised]) {
    assert.equal(a.voice.trace.decisions[1].input, transcript);
    assert.equal(a.text.trace.decisions[1].input, r1.correction);
    assert.equal(a.voice.wrote, 0);
    assert.equal(a.voice.writes, 1);
  }
});

test("only the label changes when relabeling and a wrong ASR time cannot be rescued by the target", () => {
  const bad = { ...observed, text: "Yes, but instead of six PM, make it nine PM." };
  const p = pair(r1, bad, "microphone");
  assert.equal(p.revised.voice.ok, false);
  assert.equal(p.revised.voice.row?.time, 1260);
  assert.deepEqual(pair({ ...r1, goal: r1.from }, bad, "file").revised.voice.row, p.revised.voice.row);
  assert.throws(() => pair(r1, observed, "synthetic"));
  assert.throws(() => pair(r1, { ...observed, text: " " }, "file"));
});

test("R01 compact time can be reconciled with an active alternative only", () => {
  const p = pair(warmup, observed, "synthetic");
  assert.equal(p.original.text.ok, true);
  assert.equal(p.original.voice.writes, 0);
  assert.equal(p.original.voice.ok, false);
  assert.equal(p.revised.voice.row?.time, 1170);
  assert.equal(p.revised.voice.ok, true);
  assert.equal(run(warmup, "930 p.m. works for me.", spokenPlanner).writes, 0);
  assert.equal(run(warmup, "630 p.m. works for me.", spokenPlanner).row?.time, 1110);
  assert.equal(run(warmup, "630", spokenPlanner).writes, 0);
  assert.equal(run(warmup, "No thanks.", spokenPlanner).writes, 0);
  assert.ok(pair(warmup, { ...observed, text: "7:30 PM works for me." }, "synthetic").original.voice.ok);
});

test("four corrections and both word orders work in a controlled punctuation probe", () => {
  for (const t of lessons.slice(0, 4)) {
    for (const input of [t.correction, t.correction.replaceAll(",", "")]) {
      const result = run(t, input, spokenPlanner);
      assert.ok(result.ok);
      assert.equal(result.wrote, 0);
      assert.equal(result.writes, 1);
    }
  }
  const initial = start("restaurant", anchor);
  const offered = apply(initial, plan(initial, r1.first));
  assert.deepEqual(spokenPlanner(offered, "No thanks.").turn, plan(offered, "No thanks.").turn);
});

test("original dialog and fault fixtures retain their intended results", async () => {
  for (const c of cases)
    assert.deepEqual((await runWith(c, async (s, input) => spokenPlanner(s, input))).errors, [], c.id);
});
