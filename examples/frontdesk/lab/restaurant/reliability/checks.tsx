import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { report as metrics } from "../metrics/report";
import { FiveStudy } from "../live/c1/FiveStudy";
import type { Review } from "../live/review";
import first from "../live/first-round.en.json";
import { evaluateCase, report, score } from "./report";
import { ReliabilityLesson } from "./ReliabilityLesson";

const data = report();
const [original, retest] = data.tracks;
const c1 = retest.groups.find((g) => g.provider === "openai" && g.version === "v3")!;
const sample = metrics().tracks[0].entries.filter((e) => e.provider === "openai" && e.caseId === "B2");

test("Both measures match exhaustive enumeration for every pass count and k through seven repeats", () => {
  for (let n = 1; n <= 7; n++) {
    for (let passed = 0; passed <= n; passed++) {
      for (let k = 1; k <= n; k++) {
        let subsets = 0, any = 0, all = 0;
        for (let mask = 1; mask < 2 ** n; mask++) {
          const selected = Array.from({ length: n }, (_, i) => i).filter((i) => mask & (1 << i));
          if (selected.length !== k) continue;
          subsets++;
          if (selected.some((i) => i < passed)) any++;
          if (selected.every((i) => i < passed)) all++;
        }
        assert.deepEqual(score(n, passed, k), {
          k, subsets, any, all, passAtK: any / subsets, passHatK: all / subsets,
        });
      }
    }
  }
});

test("Invalid counts, duplicate observations and groups that mix experiments cannot produce rates", () => {
  for (const [n, c, k] of [[0, 0, 1], [3, 2, 0], [3, 2, 4], [3, 4, 1], [3, -1, 1], [5, 4, 2.5]])
    assert.throws(() => score(n, c, k));
  assert.throws(() => evaluateCase(sample, 5), /Incomplete/);
  assert.throws(() => evaluateCase([sample[0], sample[0], sample[2]], 3), /duplicated/);
  for (const change of [{ version: "v2" }, { model: "other" }, { caseId: "B1" }, { repeat: 4 }])
    assert.throws(() => evaluateCase([{ ...sample[0], ...change }, ...sample.slice(1)], 3), /Mismatched/);
});

test("Provider and version groups retain six shared C1 episodes and 54 unique original IDs", () => {
  const groups = data.tracks.flatMap((t) => t.groups);
  const runs = groups.flatMap((g) => g.cases.flatMap((c) => c.runs));
  assert.deepEqual([original.groups.length, retest.groups.length, runs.length], [2, 6, 60]);
  assert.equal(new Set(runs.map((r) => r.id)).size, 54);
  assert.equal(runs.filter((r) => r.reused).length, 6);
  for (const r of runs.filter((r) => r.reused))
    assert.ok(runs.some((other) => !other.reused && r.id === other.id && r.started === other.started));
  for (const track of data.tracks) for (const g of track.groups) {
    assert.equal(g.task.length, track.n);
    for (const curve of [g.task, g.process!]) {
      assert.equal(curve[0].passAtK, curve[0].passHatK);
      for (let i = 1; i < curve.length; i++) {
        assert.ok(curve[i].passAtK >= curve[i - 1].passAtK);
        assert.ok(curve[i].passHatK <= curve[i - 1].passHatK);
      }
    }
  }
});

test("Equal case weights distinguish solving all five cases once from solving four consistently", () => {
  const claude = original.groups.find((g) => g.provider === "anthropic")!;
  const gpt = original.groups.find((g) => g.provider === "openai")!;
  assert.deepEqual(claude.task[2], { k: 3, passAtK: 1, passHatK: 4/5 });
  assert.deepEqual(claude.process![2], { k: 3, passAtK: 3/5, passHatK: 3/5 });
  assert.deepEqual(gpt.task[2], { k: 3, passAtK: 2/5, passHatK: 2/5 });
  const refusal = claude.cases.find((c) => c.caseId === "C3")!;
  assert.deepEqual([refusal.task[0].any, refusal.task[2].any, refusal.task[2].all], [2, 1, 0]);
  assert.equal(refusal.process![2].any, 0);
});

test("C1 v3 preserves occurrence order and evaluates all subsets rather than the first k calls", () => {
  const group = c1.cases[0];
  assert.deepEqual(group.runs.map((r) => r.repeat), [4, 5, 1, 2, 3]);
  assert.deepEqual(group.runs.filter((r) => !r.task).map((r) => r.id), ["v3/openai/C1/2"]);
  assert.deepEqual(group.task.map((s) => [s.any, s.all, s.subsets]),
    [[4, 4, 5], [10, 6, 10], [10, 4, 10], [5, 1, 5], [1, 0, 1]]);
  assert.deepEqual(group.task, group.process);
});

test("B2 keeps the recorded review and withholds unresolved process scores without losing task results", () => {
  const recorded = evaluateCase(sample, 3);
  assert.equal(recorded.runs[2].automatic, "review");
  assert.equal(recorded.process![2].all, 1);
  const pending = evaluateCase(sample.map((r) => r.repeat === 3 ? { ...r, process: "review" } : r), 3);
  assert.equal(pending.pending, 1);
  assert.equal(pending.process, null);
  assert.deepEqual(pending.task, recorded.task);
});

test("Default lesson exposes the failed run, links to its chronological replay and exports the report", () => {
  const html = renderToStaticMarkup(<ReliabilityLesson />);
  for (const text of ["10/10 combinations", "4/10 combinations", "Run 4 by start time", "v3/openai/C1/2"])
    assert.ok(html.includes(text), text);
  const query = new URLSearchParams(html.match(/href="\?([^"]*compare=3[^"]*)"/)![1].replaceAll("&amp;", "&"));
  const replay = renderToStaticMarkup(<FiveStudy query={query} before={first as unknown as Review}
    models={{ openai: "GPT", anthropic: "Claude" }} Panel={({ r }) => <span>{r.started}</span>} />);
  assert.ok(replay.includes(c1.cases[0].runs[3].started));
  const link = html.match(/href="data:application\/json;charset=utf-8,([^"]+)"/);
  assert.ok(link);
  assert.deepEqual(JSON.parse(decodeURIComponent(link[1].replaceAll("&#x27;", "'"))), data);
});
