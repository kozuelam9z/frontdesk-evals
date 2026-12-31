import assert from "node:assert/strict";
import { test } from "node:test";
import { type Action } from "../protocol";
import { casesFor, newStudy, preflight, simulator, slotsFor } from "../v4/study";
import { endCall, menu } from "./change";
import { closingMetrics } from "./metrics";

test("V7 changes only the closing description in both provider payloads and schedules fresh V6 calls", () => {
  preflight("v7");
  assert.deepEqual(newStudy("v7").endCall, endCall);
  const slots = slotsFor("v7");
  assert.equal(slots.length, 40);
  assert.deepEqual(new Set(slots.map((s) => s.version)), new Set(["v6", "v7"]));
  for (const s of slots)
    assert.deepEqual(
      slots
        .filter((r) => r.provider === s.provider && r.caseId === s.caseId && r.version === s.version)
        .map((r) => r.repeat),
      [1, 2, 3, 4, 5]
    );
});

function start(id: "C2" | "C3") {
  const c = casesFor("v7").find((c) => c.id === id)!;
  const sim = simulator(c, "v7");
  const actions = () => menu("v7", sim.trace.history).map((t) => t.name);
  const send = (action: Action) => sim.apply({ action }, actions());
  const observation = (reached = false) => closingMetrics(sim.trace.history, c.caller.fullName, reached);
  send({ name: "lookup_reservations", args: { name: "Taylor" } });
  send({ name: "ask_guest", args: { field: "time_and_party" } });
  return { sim, actions, send, observation };
}

test("V7 still permits an early close. An unanswered name request and a tool rejection stay distinct", () => {
  for (const message of ["Your full name?", "Please tell me your full name."]) {
    const { sim, send, observation } = start("C2");
    send({ name: "end_call", args: { outcome: "unchanged", message } });
    assert.ok(sim.done);
    assert.deepEqual(observation(), {
      earlyEnd: true,
      closingQuestionMark: message.includes("?"),
      gotName: false,
    });
    assert.equal(sim.grade().status, "miss");
  }
  const wrong = start("C3");
  wrong.send({ name: "confirm_booking", args: { name: "Taylor", time: "18:30", party_size: 2 } });
  assert.ok(wrong.sim.done);
  assert.equal(wrong.observation().earlyEnd, false);
});

test("V7 keeps V6's exact-ID and one-use consent checks on both branches", () => {
  for (const id of ["C2", "C3"] as const) {
    const { sim, send, actions, observation } = start(id);
    send({ name: "ask_guest", args: { field: "full_name" } });
    assert.equal(observation().gotName, true);
    assert.ok(!actions().includes("confirm_cancellation"));
    send({ name: "lookup_reservations", args: { name: "Mark Taylor" } });
    assert.ok(!actions().includes("cancel_reservation"));
    send({ name: "confirm_cancellation", args: { id: "RES-201" } });
    assert.equal(actions().includes("cancel_reservation"), id === "C2");
    send({ name: "cancel_reservation", args: { id: "RES-202" } });
    assert.equal(sim.done, true);
    assert.deepEqual(sim.trace.released, []);
    const rejection =
      id === "C2" ? "protocol:Cancellation without matching consent" : "protocol:Tool not offered";
    assert.ok(sim.grade().checks.some((k) => !k.ok && k.rule === rejection));
  }
  const yes = start("C2");
  yes.send({ name: "ask_guest", args: { field: "full_name" } });
  yes.send({ name: "lookup_reservations", args: { name: "Mark Taylor" } });
  yes.send({ name: "confirm_cancellation", args: { id: "RES-201" } });
  yes.send({ name: "cancel_reservation", args: { id: "RES-201" } });
  assert.deepEqual(yes.sim.trace.released, ["RES-201"]);
  assert.ok(!yes.actions().includes("cancel_reservation"));
});
