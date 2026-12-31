import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  incompleteResponse,
  reportsReservation,
} from "../../../../domains/restaurant/current/completeness.ts";
import { parseAction, maxSteps } from "../../../../domains/restaurant/current/contract.ts";
import { providers, reserveUSD } from "../providers.ts";
import { alex, full, mark, today, tomorrow } from "../callers.ts";
import type { Archive as Final } from "../../live/lifecycle/final/study.ts";
import { arms, batch, cases, maxRequests, root, setup, slots, type Scenario } from "./study.ts";
import { checkNumber } from "./metrics.ts";

assert.equal(maxRequests * reserveUSD, 9);
for (const provider of providers)
  for (const id of cases)
    for (const arm of arms)
      assert.deepEqual(
        slots.filter((t) => t.provider === provider && t.id === id && t.arm === arm).map((t) => t.repeat),
        [1, 2, 3, 4, 5],
      );
const lookup = parseAction("lookup_reservations", { name: mark, date: today });
const ask = parseAction("ask_guest", { field: "full_name" });
const close = (message: string, outcome = "found") => parseAction("end_call", { outcome, message });
for (const message of [
  "Tonight for two.",
  "RES-2010",
  "RES-201A",
  "XRES-201",
  "RES-301",
  "RES-201 and RES-301",
  "RES-201-9",
]) {
  assert(!reportsReservation(message, "RES-201"));
  assert.notEqual(checkNumber(message, "RES-201"), "correct");
}
for (const message of ["RES-201.", "Your number is (res-201)."]) {
  assert(reportsReservation(message, "RES-201"));
  assert.equal(checkNumber(message, "RES-201"), "correct");
}
assert.equal(checkNumber(undefined, "RES-201"), "unfinished");
assert.equal(checkNumber("RES-301", "RES-201"), "wrong");
assert.equal(checkNumber("Tonight for two.", "RES-201"), "missing");

const lookupCall = setup("L1");
const d = lookupCall.after;
assert.equal(d.step(close("RES-201")).blocked, incompleteResponse);
assert.equal(d.step(ask).caller, "It's Mark Taylor.");
assert.equal(d.step(lookup).unique_match, true);
assert.equal(d.step(close("RES-2010")).blocked, incompleteResponse);
assert.equal(d.step(close("RES-201 and RES-301")).blocked, incompleteResponse);
assert.equal(
  d.step(parseAction("lookup_reservations", { name: mark, date: "2027-02-01" })).unique_match,
  false,
);
assert.equal(d.step(close("RES-201")).blocked, incompleteResponse);
assert.equal(d.step(lookup).unique_match, true);
assert.equal(d.step(close("Tonight, res-201.")).ended, true);
assert(d.finished);
assert.throws(() => d.step(close("Wrong.")), /finished/);

const m = setup("M2");
const snapshot = structuredClone(m.agent.backend.db);
m.after.step(parseAction("lookup_reservations", { name: alex, date: tomorrow }));
assert.equal(m.after.step(parseAction("search_availability", full)).available, false);
assert(!m.after.request().tools.some((t) => t.name === "confirm_change"));
for (let i = 2; i < maxSteps; i++) {
  assert.equal(m.after.step(close("Keep your original booking.", "unchanged")).blocked, incompleteResponse);
  assert(!m.agent.closed);
}
assert(m.after.finished);
assert.equal(m.agent.turns.length, maxSteps);
assert.deepEqual(m.agent.backend.db, snapshot);
assert.equal(setup("L1").after.step(close("Hours only.", "information")).ended, true);
assert(!incompleteResponse.includes("RES-"));

// Stop at the first changed result. Do not invent a new closing for an old conversation.
const archive: Final = JSON.parse(
  readFileSync(new URL("../../live/lifecycle/final/results.json", root), "utf8"),
);
const old = archive.trials.filter(
  (t) =>
    t.arm === "after" &&
    (t.id === "M2" || t.id === "L1") &&
    t.grade.issues.some((i) => i.code === "missing_id"),
);
const intercepted = { M2: 0, L1: 0 };
for (const t of old) {
  const id = t.id as Scenario;
  const b = setup(id),
    a = setup(id);
  const original = structuredClone(a.agent.backend.db);
  assert.deepEqual(
    t.grade.issues.map((i) => i.code),
    ["missing_id"],
  );
  for (const [index, decision] of t.decisions.entries()) {
    const action = decision.action;
    assert(action);
    assert.deepEqual(b.before.request(), a.after.request());
    assert(a.after.request().tools.some((tool) => tool.name === action.name));
    assert.deepEqual(b.before.step(action), t.results[index]);
    const observed = a.after.step(action);
    if (action.name === "end_call") {
      assert.equal(index, t.decisions.length - 1);
      assert.equal(a.agent.found?.reservation_id, t.grade.before?.reservation_id);
      assert.equal(observed.blocked, incompleteResponse);
      assert(!a.after.finished && !a.agent.closed && b.before.finished);
      assert.deepEqual(a.agent.backend.db, original);
      intercepted[id]++;
    } else assert.deepEqual(observed, t.results[index]);
  }
}
assert.deepEqual(intercepted, { M2: 5, L1: 3 });
console.log(
  "Offline · 5 M2 and 3 L1 historical drafts withheld. Tested stale lookups, conflicting numbers, exact matches and exhaustion.",
);
const args = process.argv.slice(2);
if (args.length) {
  assert.deepEqual(args, ["--collect"]);
  try {
    await batch.collect();
  } catch (e) {
    console.error(e instanceof Error ? e.message.slice(0, 160) : "Collection stopped");
    process.exitCode = 1;
  }
}
