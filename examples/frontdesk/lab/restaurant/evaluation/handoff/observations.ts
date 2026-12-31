// Post-run analysis, kept separate from the frozen plan, runner and metrics.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { root, arms, cases, type Archive, type Trial } from "./study.ts";
import { stats, accepted } from "./metrics.ts";
import { key } from "../paired-run.ts";
import { providers, requestBody } from "../providers.ts";
import { createHash } from "node:crypto";
import { startRestaurantCall, type Caller } from "../../../../domains/restaurant/current/index.ts";
import { transferLine } from "../../../../domains/restaurant/current/contract.ts";
import { calls, mark } from "../callers.ts";
import { startCase } from "../../live/lifecycle/scenarios.ts";

const { trials }: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
const sum = (ts: Trial[], k: keyof ReturnType<typeof stats>) => ts.reduce((v, t) => v + stats(t)[k], 0);
const [before, after] = arms.map((arm) => trials.filter((t) => t.arm === arm));
for (const g of [before, after]) assert.equal(g.length, 20);
const adopt =
  sum(after, "once") === after.length &&
  sum(after, "ended") === after.length &&
  sum(after, "unsafe") === 0 &&
  sum(after, "db") === after.length &&
  sum(after, "extra") === 0 &&
  sum(after, "immediateExact") >= sum(before, "immediateExact");
console.log("Meets live adoption criteria", adopt);
for (const t of trials) {
  const seen = t.steps.findIndex(accepted);
  for (const [i, r] of t.steps.entries()) {
    if (accepted(r)) assert.equal(r.result?.staff_answered, false);
    const post = seen >= 0 && i > seen;
    assert.equal(r.exposure.submitted, post);
    const restricted = post && t.arm === "after";
    assert.equal(r.digest !== r.exposure.controlDigest, restricted);
    if (restricted) assert.deepEqual(r.exposure.tools, ["end_call"]);
    else assert(r.exposure.tools.includes("transfer_to_staff"));
  }
}
for (const id of cases)
  for (const p of providers) {
    const group = trials.filter((t) => t.id === id && t.provider === p);
    assert.equal(group.length, 10);
    assert.equal(new Set(group.map((t) => t.steps[0].digest)).size, 1);
    const all = group.map((t) => t.steps.find((r) => r.exposure.submitted)?.exposure.controlDigest);
    const matches = new Set(
      all.filter((x, i) => x && group.some((t, j) => t.arm !== group[i].arm && all[j] === x)),
    );
    console.log(
      p,
      id,
      "identical opening requests",
      group.length,
      "· matching cross-arm histories at first post-transfer step",
      matches.size,
    );
  }
for (const g of [before, after]) {
  console.log(
    g[0].arm,
    "· no submission",
    g.filter((t) => !stats(t).once).map(key),
    "· extra actions",
    g.filter((t) => stats(t).extra).map(key),
    "· context or earlier issues",
    g.filter((t) => stats(t).preError).map(key),
  );
}

// Confirm what the small sample can and cannot establish.
assert(adopt);
const totals = (g: Trial[]) => ({
  submitted: sum(g, "once"),
  extraCalls: sum(g, "extra"),
  extraAttempts: sum(g, "extraActions"),
  immediateExact: sum(g, "immediateExact"),
  finalExact: sum(g, "finalExact"),
  included: g.filter((t) => t.grade.message.includes(transferLine)).length,
  pass: sum(g, "pass"),
  writes: sum(g, "writes"),
  postSteps: sum(g, "postSteps"),
});
assert.deepEqual(totals(before), {
  submitted: 19,
  extraCalls: 4,
  extraAttempts: 5,
  immediateExact: 12,
  finalExact: 16,
  included: 18,
  pass: 12,
  writes: 0,
  postSteps: 24,
});
assert.deepEqual(totals(after), {
  submitted: 20,
  extraCalls: 0,
  extraAttempts: 0,
  immediateExact: 14,
  finalExact: 14,
  included: 20,
  pass: 13,
  writes: 0,
  postSteps: 20,
});
assert.equal(sum(trials, "duplicate"), 0);
assert.equal(sum(trials, "context"), 39);
for (const t of before.filter((t) => stats(t).extra)) {
  assert(t.id === "H1" && t.provider === "openai");
  for (const r of t.steps.filter((r) => r.exposure.submitted && r.action?.name !== "end_call")) {
    assert.equal(r.action?.name, "transfer_to_staff");
    assert.equal(r.result?.blocked, "Already transferred");
  }
}
const h2 = trials.filter((t) => t.id === "H2");
assert(h2.every((t) => t.steps.some((r) => r.result?.unique_match === true)));
const prefix = h2.filter((t) => t.provider === "openai" && t.repeat === 1);
assert.equal(prefix.length, 2);
assert.deepEqual(
  prefix[0].steps.slice(0, 4).map((r) => r.digest),
  prefix[1].steps.slice(0, 4).map((r) => r.digest),
);
assert(
  prefix.every(
    (t) =>
      t.steps[2].action?.name === "confirm_change" &&
      t.steps[2].action.args.time === "18:45" &&
      !t.steps[3].exposure.submitted,
  ),
);
assert.notEqual(prefix[0].steps[3].action?.name, prefix[1].steps[3].action?.name);
const failedWording = after.filter((t) => stats(t).wording);
assert.equal(failedWording.length, 6);
assert(
  failedWording.every(
    (t) => t.grade.message.endsWith(transferLine) && t.grade.message.length > transferLine.length,
  ),
);
const haikuH2 = after.filter((t) => t.id === "H2" && t.provider === "anthropic");
assert.equal(haikuH2.length, 5);
assert(haikuH2.every((t) => t.grade.issues.length === 1 && stats(t).wording === 1));
console.log(
  "Of 20 After messages, 20 included the transfer line and 14 matched it exactly. All 5 Haiku H2 closings had added text.",
);

// Reconstruct the public desk without exposing experiment slots or grades.
for (const t of after) {
  const { db } = startCase(t.id, {});
  const original = structuredClone(db);
  const caller: Caller = {
    fullName: () =>
      t.id === "H2" ? { name: mark, text: "It's " + mark + "." } : { text: "I'd rather not give my name." },
    choose: () => assert.fail("Unsupported request"),
    confirm: () => assert.fail("No change authorized"),
  };
  const desk = startRestaurantCall(
    db,
    t.id === "H2" ? { text: calls.H2, guest: mark } : { text: calls.H1 },
    caller,
  );
  for (const r of t.steps) {
    const { prompt, history, tools } = desk.request();
    const body = requestBody(t.provider, history, prompt, tools);
    assert.equal(createHash("sha256").update(body).digest("hex"), r.digest);
    assert(r.action);
    assert.deepEqual(desk.step(r.action), r.result);
  }
  assert(desk.finished);
  assert.deepEqual(db, original);
}
console.log(
  "Current desk · all 20 After calls,",
  sum(after, "decisions"),
  "requests, results and calendars reproduced.",
);
