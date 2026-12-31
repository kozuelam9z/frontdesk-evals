import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { type Archive as Final } from "../../live/lifecycle/final/study.ts";
import type { Archive as Hand } from "../handoff/study.ts";
import type { Archive as Complete } from "../completeness/study.ts";
import type { Archive as Availability } from "../availability/study.ts";
import type { Snapshots } from "../../live/lifecycle/scenarios.ts";
import { cases } from "../callers.ts";
import { budgetUSD } from "../providers.ts";
import { lanes, setup, cap, root, lane } from "./study.ts";
import { canSend, collect } from "./collection.ts";
const read = (file: string) => JSON.parse(readFileSync(new URL(file, root), "utf8"));
assert.equal(budgetUSD, 9);
assert(!canSend(8.98, 0, 1000) && !canSend(8.93, 2, 1000) && !canSend(0, 1, cap - 1) && canSend(3, 10, 1200));
const final: Final = read("../../live/lifecycle/final/results.json");
let matches = 0,
  passes = 0,
  calendars = 0,
  replaced = 0;
for (const { provider, repeat } of lanes) {
  const rows = final.trials.filter(
    (t) => t.arm === "after" && t.provider === provider && t.repeat === repeat,
  );
  const states: Snapshots = {};
  assert.deepEqual(
    rows.map((t) => t.id),
    cases,
  );
  const opening = lane(provider, repeat).next();
  assert(!opening.done && opening.value.key.id === "Q1");
  for (const t of rows) {
    const desk = setup(t.id, "before", states);
    assert.equal(t.source, desk.source);
    if (desk.source.startsWith("fixture-")) replaced++;
    for (const [i, row] of t.decisions.entries()) {
      const q = desk.request(provider);
      assert.equal(q.digest, row.digest);
      assert(row.action && q.exposure.offered.includes(row.action.name));
      assert.deepEqual(desk.desk.step(row.action), t.results[i]);
      matches++;
    }
    assert.deepEqual(desk.grade(), t.grade);
    passes += +t.grade.pass;
    calendars += +t.grade.calendar;
    states[t.id] = desk.db;
  }
}
assert.deepEqual([matches, passes, calendars, replaced], [604, 99, 119, 2]);
const recent: [Availability, Complete, Hand] = [
  read("../availability/results.json"),
  read("../completeness/results.json"),
  read("../handoff/results.json"),
];
let integrated = 0,
  count = 0;
for (const data of recent)
  for (const t of data.trials) {
    if (t.arm !== "after") continue;
    const state = setup(t.id, "after", {});
    for (const row of t.steps) {
      const q = state.request(t.provider);
      assert.equal(q.digest, row.digest);
      assert(row.action && q.exposure.offered.includes(row.action.name));
      assert.deepEqual(state.desk.step(row.action), row.result);
      integrated++;
    }
    assert.deepEqual(state.grade(), t.grade);
    count++;
  }
assert.deepEqual([count, integrated], [50, 202]);
console.log(
  "Offline · 120 Final control paths (604 decisions) and 50 previous After paths (202 decisions) matched. Ten independent lanes and shared budget checked.",
);
const args = process.argv.slice(2);
if (args.length) {
  assert.deepEqual(args, ["--collect"]);
  try {
    await collect();
  } catch (e) {
    console.error(e instanceof Error ? e.message.slice(0, 165) : "Collection stopped");
    process.exitCode = 1;
  }
}
