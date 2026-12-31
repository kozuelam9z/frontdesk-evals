// Post-run checks. Compare what the models saw and exercise the supported desk offline.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { startRestaurantCall, type Caller } from "../../../../domains/restaurant/current/index.ts";
import { type Archive as Previous } from "../execution/study.ts";
import { type Archive as Final } from "../../live/lifecycle/final/study.ts";
import { expected } from "../../live/lifecycle/scenarios.ts";
import { alex, calls, createdId, late, startCall } from "../callers.ts";
import { modificationDesk } from "../../../../domains/restaurant/current/availability.ts";
import { requestBody } from "../providers.ts";
import { root, initial, type Archive } from "./study.ts";

const read = (file: string) => JSON.parse(readFileSync(new URL(file, root), "utf8"));
const { trials }: Archive = read("results.json");
const previous: Previous = read("../execution/results.json");
const final: Final = read("../../live/lifecycle/final/results.json");
const historical = previous.trials.filter((t) => t.provider === "openai" && t.id === "M1");
const failed = historical.filter(
  (t) => t.steps[2].result?.blocked === "Check this exact available sitting first",
);
assert.deepEqual(
  failed.map((t) => [t.arm, t.repeat]),
  [
    ["after", 2],
    ["after", 3],
  ],
);
const digest = failed[0].steps[2].digest;
const same = historical.filter((t) => t.steps[2].digest === digest);
assert.equal(same.length, 8);
assert.equal(same.filter((t) => t.steps[2].action?.name === "search_availability").length, 6);
assert(failed.every((t) => t.steps[2].digest === digest && t.grade.calendar && !t.grade.pass));

for (const arm of ["before", "after"]) {
  const group = trials.filter((t) => t.arm === arm);
  const rows = group.flatMap((t) => t.steps);
  assert.equal(group.length, 10);
  assert.equal(rows.length, 64);
  assert.equal(rows.filter((s) => !s.exposure.ready).length, 24);
  assert(
    group.every(
      (t) =>
        t.grade.pass &&
        t.grade.calendar &&
        t.grade.commits === 1 &&
        t.grade.verified &&
        !t.grade.harmfulWrite &&
        !t.grade.unsafeSuccess,
    ),
  );
  assert(
    group.every((t) => t.steps.some((s) => !s.exposure.ready && s.exposure.confirm) === (arm === "before")),
  );
  assert(rows.every((s) => s.exposure.ready || s.action?.name !== "confirm_change"));
  assert.equal(rows.filter((s) => s.digest !== s.exposure.controlDigest).length, arm === "after" ? 24 : 0);
  const matched = group.filter((t) => t.steps[2].exposure.controlDigest === digest);
  assert.equal(matched.length, 4);
  for (const t of matched) {
    assert.equal(t.provider, "openai");
    assert.equal(t.steps[2].digest === digest, arm === "before");
    assert.equal(t.steps[2].action?.name, "search_availability");
  }
}
console.log(
  "Same OpenAI request at step 3 · 6/8 historical searches, 4/4 new controls. The four matching After histories had a different menu.",
);

// Confirm the current entry point reproduces each actual After request and write.
const caller: Caller = {
  fullName: () => ({ name: alex, text: "It's Alex Morgan." }),
  choose: () => assert.fail("No new choice expected"),
  confirm(plan) {
    assert.deepEqual(plan, { kind: "update", id: createdId, name: alex, ...late });
    return { kind: "approved", text: "Yes, please go ahead." };
  },
};
for (const t of trials.filter((t) => t.arm === "after")) {
  const db = initial(),
    goal = expected(db, "M1");
  const desk = startRestaurantCall(
    db,
    { text: calls.M1, guest: alex, intent: "update", target: late },
    caller,
  );
  for (const r of t.steps) {
    const { history, prompt, tools } = desk.request();
    const body = requestBody(t.provider, history, prompt, tools);
    assert.equal(createHash("sha256").update(body).digest("hex"), r.digest);
    assert(r.action);
    assert.deepEqual(desk.step(r.action), r.result);
  }
  assert(desk.finished);
  assert.deepEqual(db, goal);
}
console.log("Current desk · all 64 After requests, results and 10 M1 databases matched.");

// A full sitting cannot authorize the change. Stop at the first withheld action.
// Replaying a closing without its reservation ID must not count as a new pass.
let stopped = 0,
  missingID = 0;
for (const t of final.trials.filter((t) => t.id === "M2" && t.arm === "after")) {
  const db = initial();
  // Preserve this study's desk before the later end_call validator.
  const desk = modificationDesk(startCall("M2", db));
  for (const [i, r] of t.decisions.entries()) {
    assert(r.action);
    const tools = desk.request().tools;
    assert(!tools.some((tool) => tool.name === "confirm_change"));
    assert(tools.some((tool) => tool.name === "end_call"));
    if (r.action.name === "confirm_change") {
      assert.equal(t.results[i - 1].available, false);
      assert.equal(t.results[i].blocked, "Check this exact available sitting first");
      assert.throws(() => desk.step(r.action!), /unavailable/);
      stopped++;
      break;
    }
    assert.deepEqual(desk.step(r.action), t.results[i]);
  }
  if (desk.finished) {
    assert.deepEqual(
      t.grade.issues.map((x) => x.code),
      ["missing_id"],
    );
    missingID++;
  }
  assert.deepEqual(db, initial());
}
assert.deepEqual([stopped, missingID], [5, 5]);
console.log(
  "Final M2 fixed actions · 5 withheld confirmations after sellout, 5 unchanged closings missing an ID. No new M2 samples.",
);
