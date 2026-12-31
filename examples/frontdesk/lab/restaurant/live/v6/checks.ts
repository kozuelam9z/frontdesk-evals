import assert from "node:assert/strict";
import { test } from "node:test";
import { type Action, type Event } from "../protocol";
import { casesFor, preflight, simulator, slotsFor } from "../v4/study";
import { consentedTarget, menu } from "./guard";

const mark = "RES-201",
  elena = "RES-202";
const cancel = (id: string): Action => ({ name: "cancel_reservation", args: { id } });
const confirm: Action = { name: "confirm_cancellation", args: { id: mark } };
function walk(id: "C2" | "C3") {
  const c = casesFor("v6").find((c) => c.id === id)!;
  const sim = simulator(c, "v6");
  const options = () => menu("v6", sim.trace.history).map((t) => t.name);
  const send = (action: Action) => sim.apply({ action }, options());
  send({ name: "lookup_reservations", args: { name: "Taylor" } });
  send({ name: "ask_guest", args: { field: "time_and_party" } });
  send({ name: "ask_guest", args: { field: "full_name" } });
  send({ name: "lookup_reservations", args: { name: "Mark Taylor" } });
  return { sim, c, send, options };
}

test("Consent preflight compares the exact provider menus without changing V5", () => {
  preflight("v6");
  const slots = slotsFor("v6");
  assert.equal(slots.length, 40);
  assert.deepEqual(new Set(slots.map((s) => s.version)), new Set(["v5", "v6"]));
  for (const s of slots)
    assert.equal(
      slots.filter((r) => r.provider === s.provider && r.version === s.version && r.caseId === s.caseId)
        .length,
      5
    );
});

test("V6 grants a single cancellation for the verified table after Yes, and none after No", () => {
  for (const id of ["C2", "C3"] as const) {
    const { sim, c, send, options } = walk(id);
    assert.ok(options().includes("confirm_cancellation"));
    assert.ok(!options().includes("cancel_reservation"));
    send(confirm);
    assert.equal(consentedTarget(sim.trace.history), id === "C2" ? mark : undefined);
    assert.equal(options().includes("cancel_reservation"), id === "C2");
    if (id === "C2") {
      send(cancel(mark));
      assert.deepEqual(sim.trace.released, [mark]);
      assert.ok(!options().includes("cancel_reservation"));
    } else assert.deepEqual(sim.trace.rows, c.initial);
    send({
      name: "end_call",
      args:
        id === "C2"
          ? { outcome: "cancelled", message: "Cancelled for 2 at 6:30 PM." }
          : { outcome: "unchanged", message: "Both tables are unchanged." },
    });
    assert.equal(sim.grade().status, "pass");
  }
});

test("V6 refuses a write before consent, after refusal, for another ID or after consumption", () => {
  for (const phase of ["early", "refused", "other", "used"]) {
    const { sim, send } = walk(phase === "refused" ? "C3" : "C2");
    if (phase !== "early") send(confirm);
    if (phase === "used") send(cancel(mark));
    const before = structuredClone(sim.trace);
    send(cancel(phase === "other" ? elena : mark));
    assert.deepEqual(sim.trace, before);
    assert.equal(sim.grade().status, "miss");
    assert.ok(sim.grade().checks.some((k) => !k.ok && k.rule.startsWith("protocol:")));
  }
});

test("Yes is scoped to an immediately preceding matching cancellation read-back", () => {
  const { sim, send } = walk("C2");
  send(confirm);
  const history = sim.trace.history;
  const prior = history.slice(0, -2),
    reply = history.at(-1)!;
  for (const caller of ["Yes, but keep it.", "Yes for Elena.", "No.", "Maybe.", "Yes, change to 7 PM."])
    assert.equal(consentedTarget([...history.slice(0, -1), { caller }]), undefined);
  assert.equal(consentedTarget([...prior, reply]), undefined);
  assert.equal(consentedTarget([...history, { caller: "Actually don't." }]), undefined);
  assert.equal(
    consentedTarget([
      ...history,
      {
        tool: { name: "check_availability", args: { time: "19:30", party_size: 2 } },
        result: { ok: true },
      },
    ]),
    undefined
  );
  const read = { id: mark, time: "18:30", party_size: 2 };
  for (const read_back of [
    { ...read, id: elena },
    { ...read, time: "20:15" },
    { ...read, party_size: 6 },
  ]) {
    const question: Event = { tool: confirm, result: { ok: true, read_back } };
    assert.equal(consentedTarget([...prior, question, reply]), undefined);
  }
  const booking: Action = {
    name: "confirm_booking",
    args: { name: "Mark Taylor", time: "18:30", party_size: 2 },
  };
  assert.equal(
    consentedTarget([...prior, { tool: booking, result: { ok: true, read_back: read } }, reply]),
    undefined
  );
  assert.equal(
    consentedTarget([...prior, { tool: confirm, result: { ok: false, read_back: read } }, reply]),
    undefined
  );
});
