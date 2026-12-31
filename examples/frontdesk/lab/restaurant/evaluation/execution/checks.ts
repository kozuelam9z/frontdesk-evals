import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { executionDesk, executionState } from "../../../../domains/restaurant/current/execution.ts";
import { startCall, createdId, alex, late, early, template } from "../callers.ts";
import { root as finalRoot, type Archive as Final } from "../../live/lifecycle/final/study.ts";
import { root as previousRoot, type Archive as Previous } from "../cancellation/study.ts";
import { initial, request, type Slot, preflight } from "./study.ts";
preflight();

const final: Final = JSON.parse(readFileSync(new URL("results.json", finalRoot), "utf8"));
const previous: Previous = JSON.parse(readFileSync(new URL("results.json", previousRoot), "utf8"));
const m1 = final.trials.find(
  (t) => t.arm === "after" && t.provider === "openai" && t.id === "M1" && t.repeat === 2,
)!;
const c2 = previous.trials.find(
  (t) => t.arm === "D" && t.provider === "openai" && t.id === "C2" && t.repeat === 4,
)!;
for (const id of ["M1", "C2"] as const) {
  const actions = id === "M1" ? m1.decisions : c2.steps;
  const s: Slot = { provider: "openai", id, repeat: 1, arm: "after" };
  const a = startCall(id, initial(id));
  const desk = executionDesk(a);
  let rejected = 0;
  for (const [i, r] of actions.entries()) {
    assert(r.action);
    const next = request(s, a);
    if (id === "C2") assert.equal(next.exposure.controlDigest, r.digest);
    if (!next.offered.includes(r.action.name)) {
      assert.equal(r.action.name, "read_reservation");
      assert.equal(next.exposure.state, "approved");
      assert(next.exposure.write);
      assert.equal(i + 1, id === "M1" ? 5 : 4);
      assert.throws(() => desk.step(r.action!), /unavailable/);
      assert.deepEqual(a.backend.db, initial(id));
      rejected++;
      break;
    }
    desk.step(r.action);
  }
  assert.equal(rejected, 1);
  // Continuing with a different action is a synthetic control, not a model response.
  assert(desk.request().tools.some((t) => t.name === "transfer_to_staff"));
  assert(desk.request().tools.some((t) => t.name === "end_call"));
  desk.step({ name: "lookup_reservations", args: { name: alex, date: late.date } });
  assert.equal(executionState(a), id === "M1" ? "approved" : "expired");
  assert.equal(request(s, a).exposure.read, id === "C2");
  if (id === "C2") {
    assert(!request(s, a).exposure.write);
    desk.step({ name: "confirm_change", args: { name: alex, id: createdId, kind: "cancel", ...late } });
    assert.equal(executionState(a), "approved");
    assert(!request(s, a).exposure.read);
  }
  desk.step({ name: "transfer_to_staff", args: { summary: "Please help check the request." } });
  assert.equal(executionState(a), "transferred");
  assert.deepEqual(a.backend.db, initial(id));
}
const declined = startCall("C3", initial("C2"));
declined.step({ name: "lookup_reservations", args: { name: alex, date: late.date } });
declined.step({ name: "confirm_change", args: { name: alex, id: createdId, kind: "cancel", ...late } });
assert.equal(executionState(declined), "declined");
assert.deepEqual(executionDesk(declined).request(), declined.request());
const e = startCall("E1", structuredClone(template));
const d = executionDesk(e);
d.step({ name: "search_availability", args: early });
d.step({ name: "confirm_change", args: { name: alex, kind: "book", id: "NEW", ...early } });
assert.deepEqual(d.request(), e.request());
d.step({ name: "book_reservation", args: { name: alex, ...early } });
const read = { name: "read_reservation", args: { id: createdId } } as const;
assert(d.step(read).error);
assert.equal(executionState(e), "submitted");
assert(d.request().tools.some((t) => t.name === read.name));
assert(d.step(read).reservation);
assert.equal(executionState(e), "verified");
console.log(
  "Passed · original missed writes reached their first unavailable reads at M1 step 5 and C2 step 4. Renewals, handoff, refusal and timeout recovery checked offline.",
);
