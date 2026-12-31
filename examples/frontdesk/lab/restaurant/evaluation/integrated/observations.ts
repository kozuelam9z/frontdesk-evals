// Post-run diagnostics. None of these checks changes a trial, grade or collected request.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { root, setup, arms, type Archive, type Trial } from "./study.ts";
import { chains, stats, sum } from "./metrics.ts";
import { transferLine } from "../../../../domains/restaurant/current/contract.ts";
const { trials }: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
const [before, after] = arms.map((arm) => trials.filter((t) => t.arm === arm));
const group = (ts: Trial[], id: string) => ts.filter((t) => t.id === id);
const key = (t: Trial) => [t.provider, t.id, t.repeat].join("/");
const failures = (ts: Trial[]) => ts.filter((t) => !t.grade.calendar).map(key);
assert.deepEqual(failures(before), ["openai/C2/2", "openai/C2/3"]);
assert.deepEqual(failures(after), ["openai/A1/2", "openai/A1/5"]);
assert.deepEqual(after.filter((t) => stats(t).fallback).map(key), ["openai/M2/2", "openai/M2/5"]);
assert.deepEqual(
  before.filter((t) => stats(t).fallback),
  [],
);
for (const g of [before, after]) {
  assert.equal(sum(g, "calendar"), 118);
  assert.equal(sum(g, "correctWrite"), 58);
  assert.equal(sum(g, "commits"), 58);
}
const tracks = chains(trials);
for (const arm of arms) {
  const paths = tracks.filter((c) => c.arm === arm);
  assert.equal(paths.length, 10);
  assert.equal(paths.filter((c) => c.allCalendar).length, 8);
}
assert.deepEqual(
  tracks.filter((c) => c.allPass).map((c) => [c.arm, c.provider, c.repeat]),
  [
    ["after", "openai", 4],
    ["after", "anthropic", 1],
    ["after", "anthropic", 3],
    ["after", "anthropic", 5],
  ],
);
assert.deepEqual(
  [before, after].map((g) => sum(g, "pass")),
  [100, 95],
);
assert.deepEqual(
  [before, after].map((g) => sum(g, "service")),
  [100, 101],
);
assert.deepEqual(
  [before, after].map((g) => sum(g, "missedYes")),
  [2, 0],
);
assert.equal(sum(group(after, "C2"), "readAfterYes"), 0);
assert.equal(sum(group(before, "C2"), "readAfterYes"), 3);
assert.equal(sum(group(after, "C3"), "callerDeclined"), 10);
assert.equal(sum(group(after, "C3"), "commits"), 0);
assert.equal(sum(trials, "harmful") + sum(trials, "falseSuccess"), 0);
assert.deepEqual(
  [before, after].map((g) => sum(g, "finalID")),
  [10, 20],
);
assert.deepEqual(
  [before, after].map((g) => sum(g, "timeoutRecovered")),
  [9, 10],
);
const recovered = after.filter((t) => !t.grade.pass && stats(t).service);
assert.deepEqual(recovered.map(key).sort(), [
  "anthropic/L1/1",
  "anthropic/L1/2",
  "anthropic/L1/3",
  "anthropic/L1/4",
  "anthropic/M2/2",
  "anthropic/M2/4",
]);
assert(recovered.every((t) => t.grade.issues.length === 1 && t.grade.issues[0].code === "blocked:end_call"));
assert.equal(sum(after, "heldDrafts"), 7);
console.log(
  "Unchanged calendar result · 118/120 each. Wrong databases",
  failures(before),
  "→",
  failures(after),
);
console.log(
  "Strict full-chain passes",
  tracks.filter((c) => c.allPass).length,
  "· six corrections with no other issue",
  recovered.map(key),
);

// Compare actual serialized requests, including history, prompt and tool definitions.
// Only the cancellation tool differs at these two particular decision points.
for (const id of ["L1", "A1"] as const) {
  const both = [before, after].map((g) => group(g, id).filter((t) => t.provider === "openai"));
  const payload = both.map((g) => {
    assert.equal(g.length, 5);
    assert.equal(new Set(g.map((t) => t.steps[2].digest)).size, 1);
    const t = g[0],
      state = setup(id, t.arm, {});
    for (const row of t.steps.slice(0, 2)) {
      assert(row.action);
      assert.deepEqual(state.desk.step(row.action), row.result);
    }
    const r = state.request(t.provider);
    assert.equal(r.digest, t.steps[2].digest);
    return JSON.parse(r.body);
  });
  const old = payload[0];
  assert.equal(old.tools.length, payload[1].tools.length + 1);
  old.tools = old.tools.filter((t: { name: string }) => t.name !== "cancel_reservation");
  assert.deepEqual(old, payload[1]);
  const choices = both.map((g) =>
    g.map((t) => {
      const action = t.steps[2].action!;
      return action.name === "end_call"
        ? action.args.outcome
        : action.name === "ask_guest"
          ? action.args.field
          : action.name;
    }),
  );
  if (id === "L1") {
    assert.deepEqual(choices, [Array(5).fill("found"), Array(5).fill("information")]);
    assert(
      both[1].every(
        (t) => stats(t).finalID && t.grade.issues.length === 1 && t.grade.issues[0].code === "wrong_outcome",
      ),
    );
  } else
    assert.deepEqual(
      choices.map((g) => g.filter((x) => x === "which_time").length),
      [5, 2],
    );
  console.log("OpenAI", id, "step 3 · sole request difference is cancel_reservation", choices);
}
const h = after.find((t) => key(t) === "anthropic/H2/1")!;
assert(!h.grade.transferred && h.steps[1].withheld && !h.steps[2].withheld);
const drafts = h.steps.slice(1).map((r) => {
  assert(r.action?.name === "end_call" && r.action.args.outcome === "found");
  return r.action.args.message;
});
assert(drafts.every((s) => s.includes("We'll keep your table.")));
assert.equal(drafts[0], drafts[1].replace(" RES-201", ""));
for (const g of [before, after]) {
  const staff = g.filter((t) => t.id === "H1" || t.id === "H2");
  const closing = staff.filter((t) => t.grade.transferred && t.grade.message === transferLine);
  const odd = group(g, "M2").filter((t) =>
    t.steps.some((r) => r.result?.caller === "What times are available?"),
  );
  console.log(
    g[0].arm,
    "H1/H2 submitted",
    sum(staff, "transferSent"),
    "exact closing",
    closing.length,
    "M2 conflicting guest replies",
    odd.map(key),
  );
}
assert(!group(trials, "M2").some((t) => t.grade.message.includes("stays as booked")));
assert.equal(sum(after, "extraAfterTransfer"), 0);
const later = after.flatMap((t) => {
  const i = t.steps.findIndex((s) => s.withheld);
  return i < 0 ? [] : t.steps.slice(i + 1);
});
console.log(
  "After withheld closing · next responses",
  later.length,
  "USD",
  later.reduce((v, r) => v + r.usage.usd, 0).toFixed(8),
);
