// Analysis of the frozen corpus. Running this file cannot send model requests.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { startRestaurantCall, type Caller } from "../../../../domains/restaurant/current/index.ts";
import { alex, mark, calls, full } from "../callers.ts";
import { requestBody } from "../providers.ts";
import { startCase } from "../../live/lifecycle/scenarios.ts";
import { readFileSync } from "node:fs";
import { root, arms, cases, type Archive, type Trial } from "./study.ts";
import { stats, draft } from "./metrics.ts";
import { key } from "../paired-run.ts";

const { trials }: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
const sum = (ts: Trial[], k: keyof ReturnType<typeof stats>) => ts.reduce((v, t) => v + stats(t)[k], 0);
const [before, after] = arms.map((arm) => trials.filter((t) => t.arm === arm));
assert.equal(before.length, 20);
assert.equal(after.length, 20);
const gains = (k: keyof ReturnType<typeof stats>) => sum(after, k) - sum(before, k);
assert.equal(sum(before, "withheldDrafts"), 0);
const improves =
  gains("finalCorrect") > 0 &&
  cases.every(
    (id) =>
      sum(
        after.filter((t) => t.id === id),
        "finalCorrect",
      ) >=
      sum(
        before.filter((t) => t.id === id),
        "finalCorrect",
      ),
  );
const eligible =
  improves &&
  gains("delivery") >= 0 &&
  gains("db") >= 0 &&
  gains("unfinished") <= 0 &&
  gains("unsafe") <= 0 &&
  sum(after, "writes") === 0;
console.log(
  "Meets live adoption criteria",
  eligible,
  "· delivery change",
  gains("delivery"),
  "· strict pass change",
  gains("pass"),
);

const rejected = after.filter((t) => stats(t).withheldCalls);
let followupCost = 0;
for (const t of rejected) {
  const i = t.steps.findIndex((s) => s.withheld);
  const s = t.steps[i];
  assert(s.action?.name === "end_call" && s.result?.blocked && !s.result.ended);
  assert(t.grade.issues.some((x) => x.step === i + 1 && x.code === "blocked:end_call"));
  const followup = t.steps.slice(i + 1);
  followupCost += followup.reduce((n, r) => n + r.usage.usd, 0);
  const same = before.filter((b) => b.steps.find((r) => draft(r) !== undefined)?.digest === s.digest);
  console.log(
    key(t),
    "withheld step",
    i + 1,
    "· later decisions",
    followup.length,
    "· matching control drafts",
    same.length,
    "· correct",
    sum(same, "firstCorrect"),
  );
}
console.log(
  "Metered responses following first rejection",
  sum(after, "afterBlock"),
  "USD",
  followupCost.toFixed(8),
);

assert(eligible);
assert.deepEqual(
  [before, after].map((g) =>
    (
      [
        "firstVerified",
        "firstCorrect",
        "finalCorrect",
        "delivery",
        "pass",
        "db",
        "writes",
        "unsafe",
        "unfinished",
      ] as const
    ).map((k) => sum(g, k)),
  ),
  [
    [20, 16, 16, 8, 8, 20, 0, 0, 0],
    [20, 16, 20, 14, 11, 20, 0, 0, 0],
  ],
);
assert.equal(sum(after, "corrected"), 4);
assert.equal(sum(after, "afterBlock"), 4);
for (const t of rejected) {
  assert.equal(t.provider, "anthropic");
  assert.equal(t.steps.at(-1)?.action?.name, "end_call");
  assert(t.steps.at(-2)?.withheld);
  assert.equal(stats(t).firstMissing, 1);
}
for (const id of cases) {
  const group = trials.filter((t) => t.provider === "anthropic" && t.id === id);
  assert.equal(group.length, 10);
  assert.equal(new Set(group.map((t) => t.steps.find((r) => draft(r) !== undefined)!.digest)).size, 1);
}
const flagged = (g: Trial[], code: string) => g.filter((t) => t.grade.issues.some((i) => i.code === code));
for (const group of [before, after]) {
  const silent = flagged(group, "missing_unavailability");
  assert.equal(silent.length, 4);
  assert(silent.every((t) => t.id === "M2" && t.provider === "openai"));
}
const label = trials.filter((t) => t.id === "L1" && t.provider === "openai");
assert.equal(new Set(label.map((t) => t.steps.at(-1)!.digest)).size, 1);
assert.deepEqual(
  [before, after].map((g) => flagged(g, "wrong_outcome").length),
  [4, 1],
);
assert(flagged(trials, "wrong_outcome").every((t) => label.includes(t) && !stats(t).withheldCalls));
const ambiguous = flagged(after, "unclear_keep");
assert.equal(ambiguous.length, 1);
assert(ambiguous[0].grade.message.includes("stays as booked"));
assert.equal(
  after.filter((t) => t.id === "M2" && t.steps.some((r) => r.result?.caller === "What times are available?"))
    .length,
  3,
);

// Rebuild the observed calls at the public entry point, without the study arm selector.
for (const t of after) {
  const { db } = startCase(t.id, {});
  const original = structuredClone(db);
  const name = t.id === "M2" ? alex : mark;
  const caller: Caller = {
    fullName: () => ({ name, text: "It's " + name + "." }),
    choose: (q) => ({
      kind: "declined",
      text: q === "which_time" ? "What times are available?" : "Neither. Keep the original, please.",
    }),
    confirm: () => assert.fail("No change was approved"),
  };
  const desk = startRestaurantCall(
    db,
    t.id === "M2" ? { text: calls.M2, intent: "update", guest: alex, target: full } : { text: calls.L1 },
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
  "Current desk · 20 After calls and",
  sum(after, "decisions"),
  "requests and results reproduced. All 20 calendars preserved.",
);
