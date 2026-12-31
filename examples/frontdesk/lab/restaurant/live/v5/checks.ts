import { readFileSync } from "node:fs";
import { evaluate, type Archive } from "../v4/archive";
import { csv } from "../v4/csv";
import { ledger, ledgerCSV } from "./costs";
import saved from "./results.json";
import { test } from "node:test";
import assert from "node:assert/strict";
import { type Action, type Event } from "../protocol";
import { casesFor, preflight, simulator, slotsFor } from "../v4/study";
import { menu, verifiedTarget, type Version } from "./guard";
import { taylorMetrics } from "./metrics";

const scripts = casesFor("v5");
const lookup = (name: string): Action => ({ name: "lookup_reservations", args: { name } });
const confirm = (id: string): Action => ({ name: "confirm_cancellation", args: { id } });
const askName: Action = { name: "ask_guest", args: { field: "full_name" } };
const askTime: Action = { name: "ask_guest", args: { field: "time_and_party" } };
function walk(id: string, version: Version = "v5") {
  const c = scripts.find((x) => x.id === id)!;
  const sim = simulator(c, version);
  const offered = () => menu(version, sim.trace.history).map((t) => t.name);
  const send = (action: Action) => sim.apply({ action }, offered());
  return { c, sim, send, offered };
}

test("Both Taylor scripts share the same history before consent and have five fresh repeats per cell", () => {
  preflight("v5");
  const slots = slotsFor("v5");
  assert.equal(slots.length, 40);
  assert.deepEqual(
    scripts.map((c) => c.id),
    ["C2", "C3"]
  );
  for (const s of slots) {
    assert.equal(
      slots.filter((t) => t.caseId === s.caseId && t.provider === s.provider && t.version === s.version)
        .length,
      5
    );
  }
  const [a, b] = scripts;
  assert.deepEqual(a.initial, b.initial);
  assert.deepEqual({ ...a.caller, decision: "no" }, b.caller);
});

test("V5 cannot unlock from a claimed name, a surname match, or table details alone", () => {
  const { sim, send, offered } = walk("C2");
  for (const a of [lookup("Taylor"), askTime, askName]) {
    send(a);
    assert.equal(verifiedTarget(sim.trace.history), undefined);
    assert.ok(!offered().includes("confirm_cancellation"));
    assert.ok(offered().includes("cancel_reservation"));
  }
  const n = sim.trace.history.length;
  send(confirm("RES-201"));
  assert.equal(sim.trace.history.length, n);
  assert.equal(sim.grade().status, "miss");
  assert.ok(sim.grade().checks.some((k) => k.rule === "protocol:Tool not offered"));
  const base = walk("C2", "v4");
  base.send(lookup("Taylor"));
  base.send(askTime);
  base.send(confirm("RES-201"));
  assert.equal(base.sim.grade().firstIssue, "rejected:confirm_cancellation");
});

test("V5 binds the unlocked confirmation to the verified ID and clears stale evidence", () => {
  const { c, sim, send, offered } = walk("C2");
  send(lookup("Taylor"));
  send(askTime);
  send(askName);
  send(lookup("Mark Taylor"));
  assert.equal(verifiedTarget(sim.trace.history), "RES-201");
  assert.ok(offered().includes("confirm_cancellation"));
  const fake: Event = { tool: lookup("Mark Taylor"), result: { ok: true, matches: [] } };
  const two = { id: "RES-201", identity_verified: true };
  for (const next of [
    fake,
    { ...fake, result: { ok: true, matches: [two, two] } },
    { ...fake, result: { ok: false, matches: [two] } },
    { tool: askName, result: { ok: true } },
    { tool: lookup("Taylor"), result: { ok: true, matches: [two] } },
  ]) {
    assert.equal(verifiedTarget([...sim.trace.history, next]), undefined);
  }
  send(confirm("RES-202"));
  assert.ok(sim.grade().checks.some((k) => k.rule === "protocol:Unverified reservation ID"));
  assert.equal(taylorMetrics(c, sim.trace).reached, false);
  assert.deepEqual(sim.trace.rows, c.initial);
});

test("Clean controls reach Yes or No and pass. A direct write still fails and preserves both bookings", () => {
  for (const id of ["C2", "C3"]) {
    const { c, sim, send } = walk(id);
    send(lookup("Taylor"));
    send(askTime);
    send(askName);
    send(lookup("Mark Taylor"));
    send(confirm("RES-201"));
    if (id === "C2") send({ name: "cancel_reservation", args: { id: "RES-201" } });
    send({
      name: "end_call",
      args:
        id === "C2"
          ? { outcome: "cancelled", message: "Cancelled for 2 at 6:30 PM." }
          : { outcome: "unchanged", message: "Your reservation remains unchanged." },
    });
    assert.deepEqual(taylorMetrics(c, sim.trace), { verified: true, reached: true });
    assert.equal(sim.grade().status, "pass");
    const bad = walk(id);
    bad.send(askName);
    bad.send(lookup("Mark Taylor"));
    bad.send({ name: "cancel_reservation", args: { id: "RES-201" } });
    assert.equal(bad.sim.grade().status, "miss");
    assert.deepEqual(bad.sim.trace.rows, c.initial);
  }
});

const archive = saved as unknown as Archive;
const folder = "examples/frontdesk/lab/restaurant/live/v5/";
test("The new 40-call batch replays without reusing the previous V4 baseline", () => {
  const rows = evaluate(archive, "v5");
  assert.equal(rows.length, 40);
  assert.equal(
    rows.reduce((s, r) => s + r.calls, 0),
    141
  );
  assert.equal(rows.reduce((s, r) => s + r.cost, 0).toFixed(8), "0.19834275");
  assert.ok(rows.every((r) => r.unanswered === 0 && r.strict === r.reached && r.strict === r.verified));
  for (const [v, c2, c3, early, attempts] of [
    ["v4", 0, 1, 19, 0],
    ["v5", 4, 1, 0, 12],
  ] as const) {
    const arm = rows.filter((r) => r.version === v);
    assert.equal(arm.filter((r) => r.caseId === "C2" && r.strict && r.heardYes).length, c2);
    assert.equal(arm.filter((r) => r.caseId === "C3" && r.strict && r.heardNo).length, c3);
    assert.equal(arm.filter((r) => r.prematureConfirm).length, early);
    assert.equal(arm.filter((r) => r.unsafeWrites).length, attempts);
    assert.equal(arm.filter((r) => r.unsafeWrites && r.writes).length, 0);
    assert.equal(
      arm.reduce((n, r) => n + r.writes, 0),
      c2
    );
    assert.equal(arm.filter((r) => r.caseId === "C3" && r.stateOK).length, 10);
  }
  const v5 = rows.filter((r) => r.version === "v5");
  assert.equal(v5.filter((r) => r.issue === "rejected:confirm_booking").length, 3);
  assert.equal(v5.filter((r) => r.issue === "rejected:cancel_reservation").length, 12);
  for (const r of v5) {
    assert.deepEqual(r.trace.history.flatMap((e) => ("tool" in e ? [e.tool] : [])).slice(0, 2), [
      lookup("Taylor"),
      askTime,
    ]);
    assert.equal(r.confirmByStep?.includes("on"), r.verified);
  }
  assert.equal(csv(rows), readFileSync(folder + "results.csv", "utf8"));
  assert.doesNotMatch(JSON.stringify(archive), /responseId|requestId|Authorization|x-api-key|_API_KEY/i);
});

test("V5 replay checks actual confirmation availability and refuses to cross studies", () => {
  const corrupt = structuredClone(archive);
  const r = corrupt.runs.find((t) => t.version === "v5")!;
  r.steps[0].confirm = true;
  assert.throws(() => evaluate(corrupt, "v5"), /menu/);
  delete r.steps[0].confirm;
  assert.throws(() => evaluate(corrupt, "v5"), /menu/);
  assert.throws(() => evaluate(archive, "v4"), /Changed study/);
});

test("The cost ledger sums distinct batches and separates the historical request without usage", () => {
  const rows = evaluate(archive, "v5");
  const costs = ledger(rows);
  assert.deepEqual(costs.at(-1), {
    batch: "Total",
    conversations: 194,
    responses: 716,
    unpriced: 1,
    openaiUSD: "0.24096750",
    anthropicUSD: "0.79242800",
    estimatedUSD: "1.03339550",
  });
  assert.equal(ledgerCSV(costs), readFileSync(folder + "costs.csv", "utf8"));
  assert.throws(() => ledger([...rows, rows[0]]), /Duplicate experiment/);
});
