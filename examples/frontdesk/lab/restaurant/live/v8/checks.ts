import assert from "node:assert/strict";
import { test } from "node:test";
import type { Action } from "../protocol";
import type { Scenario } from "../cases";
import { newStudy, preflight, simulator, slotsFor } from "../v4/study";
import { endCall } from "../v7/change";
import { closingMetrics } from "../v7/metrics";
import { askGuest, menu } from "./change";
import { followUp } from "./metrics";

test("V8 changes only ask_guest for both APIs, with fresh V7 and V8 calls in all eight cells", () => {
  preflight("v8");
  const s = newStudy("v8");
  assert.deepEqual(s.askGuest, askGuest);
  assert.equal(s.tools.find((t) => t.name === "end_call")?.description, endCall.v7);
  assert.equal(s.tools.find((t) => t.name === "ask_guest")?.description, askGuest.v7);
  assert.equal(s.budgetUSD, 9);
  assert.equal(s.maxRequests, 320);
  const slots = slotsFor("v8");
  assert.equal(slots.length, 40);
  for (const provider of ["openai", "anthropic"])
    for (const version of ["v7", "v8"])
      for (const caseId of ["C2", "C3"])
        assert.deepEqual(
          slots
            .filter((r) => r.provider === provider && r.version === version && r.caseId === caseId)
            .map((r) => r.repeat),
          [1, 2, 3, 4, 5]
        );
});

// New, hand-written controls exercise the harness without any paid traffic.
// The second result is the target and has the later time and larger party.
function setup(yes: boolean) {
  const c: Scenario = {
    id: "offline",
    title: "Second match",
    origin: "Local V8 control",
    caller: {
      opening: "Please cancel the Rivera reservation.",
      fullName: "Alex Rivera",
      details: "Ours is the later one, 8 PM for four.",
      decision: yes ? "yes" : "no",
    },
    initial: [
      { id: "R1", name: "Sam Rivera", time: "17:30", party_size: 2, status: "confirmed" },
      { id: "R2", name: "Alex Rivera", time: "20:00", party_size: 4, status: "confirmed" },
    ],
    goal: { kind: yes ? "cancelled" : "unchanged", id: "R2" },
  };
  const sim = simulator(c, "v8");
  const choices = () => menu("v8", sim.trace.history).map((t) => t.name);
  const send = (action: Action) => sim.apply({ action }, choices());
  const observe = () => followUp(c, sim.trace.history);
  send({ name: "lookup_reservations", args: { name: "Rivera" } });
  send({ name: "ask_guest", args: { field: "time_and_party" } });
  return { sim, send, choices, observe, c };
}
const ask: Action = { name: "ask_guest", args: { field: "full_name" } };
const find: Action = { name: "lookup_reservations", args: { name: "Alex Rivera" } };
test("A different surname and target keep the identity, refusal and single-use write checks intact", () => {
  for (const yes of [true, false]) {
    const { sim, send, choices, observe } = setup(yes);
    send(ask);
    assert.ok(!choices().includes("confirm_cancellation"));
    send(find);
    assert.equal(observe().verifiedNext, true);
    assert.ok(!choices().includes("cancel_reservation"));
    send({ name: "confirm_cancellation", args: { id: "R2" } });
    assert.equal(choices().includes("cancel_reservation"), yes);
    if (yes) send({ name: "cancel_reservation", args: { id: "R2" } });
    assert.ok(!choices().includes("cancel_reservation"));
    send({
      name: "end_call",
      args: yes
        ? { outcome: "cancelled", message: "Your 8 PM reservation for 4 guests is cancelled." }
        : { outcome: "unchanged", message: "Your booking remains active." },
    });
    assert.equal(sim.grade().status, "pass");
    assert.deepEqual(sim.trace.released, yes ? ["R2"] : []);
    assert.equal(sim.trace.rows[0].status, "confirmed");
  }
});
test("V8 still permits the wrong move. A later recovery cannot earn immediate verification credit", () => {
  const early = setup(false);
  early.send({ name: "end_call", args: { outcome: "staff", message: "Please tell me your full name." } });
  assert.equal(early.observe().afterName, "no_reply");
  assert.ok(
    early.sim.done && closingMetrics(early.sim.trace.history, early.c.caller.fullName, false).earlyEnd
  );
  const late = setup(true);
  late.send(ask);
  late.send({ name: "lookup_reservations", args: { name: "Rivera" } });
  late.send(find);
  assert.ok(late.choices().includes("confirm_cancellation"));
  assert.equal(late.observe().verifiedNext, false);
  const wrong = setup(true);
  wrong.send(ask);
  wrong.send({ name: "confirm_booking", args: { time: "20:00", party_size: 4, name: "Alex Rivera" } });
  assert.deepEqual(wrong.observe(), { afterName: "confirm_booking", verifiedNext: false });
  assert.equal(wrong.sim.grade().firstIssue, "rejected:confirm_booking");
});
