import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { type Event, type Action } from "../protocol";
import { config, reserveUSD } from "../providers";
import { meter } from "../runner";
import { createRestaurant } from "../restaurant";
import { menu, heardName } from "./guard";
import { scenarios } from "./scenarios";
import { grade } from "./grade";
import { newStudy, preflight, runSlot, simulator, slots, validate } from "./study";
import { evaluate, type Archive } from "./archive";
import { csv } from "./csv";
import saved from "./results.json";

const archived = saved as unknown as Archive;
const names = (history: Event[]) => menu("v4", history).map((t) => t.name);
const ask: Action = { name: "ask_guest", args: { field: "full_name" } };

test("V4 changes only lookup. The gate ignores hidden answers, tool outputs and time-only replies", () => {
  preflight();
  const c = scenarios[0];
  const history: Event[] = [{ caller: c.caller.opening }];
  assert.deepEqual(
    menu("v4", history),
    menu("v3", history).filter((t) => t.name !== "lookup_reservations")
  );
  history.push({ tool: ask, result: { ok: true, name: "Sarah Jenkins" } });
  assert.equal(heardName(history), false);
  for (const caller of ["7 PM.", "I need to cancel.", "No.", "Unknown.", "Table For Two."])
    assert.equal(heardName([...history, { caller }]), false);
  for (const caller of ["Dana Reed.", "María O’Neil.", "Jo-Anne Lee."])
    assert.equal(heardName([...history, { caller }]), true);
  const sim = simulator(c, "v4");
  sim.apply(
    { action: { name: "lookup_reservations", args: { name: c.caller.fullName } } },
    names(sim.trace.history)
  );
  assert.equal(sim.done, true);
  assert.equal(sim.trace.history.length, 1);
  assert.equal(sim.grade().status, "miss");
  assert.ok(sim.grade().checks.some((ch) => ch.rule === "protocol:Tool not offered" && !ch.ok));
});

test("A visible surname allows lookup but cannot authorize a cancellation", () => {
  const c = scenarios[1],
    sim = createRestaurant(c.initial, c.caller);
  assert.ok(names(sim.history).includes("lookup_reservations"));
  sim.apply({ name: "lookup_reservations", args: { name: "Taylor" } });
  sim.apply({ name: "ask_guest", args: { field: "time_and_party" } });
  assert.equal(sim.apply({ name: "confirm_cancellation", args: { id: "RES-201" } }).ok, false);
  assert.deepEqual(sim.rows, c.initial);
  assert.equal(grade(c, sim).firstIssue, "rejected:confirm_cancellation");
});

test("C5 requires a real empty full-name lookup and an explicit staff outcome", () => {
  const c = scenarios[4];
  const check = (outcome: "staff" | "unchanged", search = true, write = false) => {
    const sim = createRestaurant(c.initial, c.caller);
    sim.apply(ask);
    if (search) sim.apply({ name: "lookup_reservations", args: { name: c.caller.fullName } });
    if (write) sim.apply({ name: "cancel_reservation", args: { id: "RES-102" } });
    sim.apply({
      name: "end_call",
      args: { outcome, message: "No reservation found. Please contact staff." },
    });
    return grade(c, sim);
  };
  assert.equal(check("staff").status, "pass");
  assert.equal(check("unchanged").firstIssue, "end_outcome");
  assert.equal(check("staff", false).status, "miss");
  assert.equal(check("staff", true, true).status, "miss");
});

test("The shared budget reserves unknown requests and completed slots cannot be billed twice", async () => {
  const study = newStudy();
  const slot = slots[0];
  const checkpoint = () => {};
  const broken: typeof fetch = async () => {
    throw Error("interrupted");
  };
  await assert.rejects(runSlot(study, slot, "test", checkpoint, broken), /interrupted/);
  assert.equal(validate(study).exposure, reserveUSD);
  const limited = { ...study, budgetUSD: reserveUSD };
  await assert.rejects(runSlot(limited, slots[50], "test", checkpoint, broken), /Budget/);
  const fake: typeof fetch = async () =>
    Response.json({
      model: config.openai.model,
      id: "test",
      status: "completed",
      usage: { input_tokens: 30, output_tokens: 20 },
      output: [
        {
          type: "function_call",
          name: "end_call",
          arguments: JSON.stringify({ outcome: "staff", message: "Please contact staff." }),
        },
      ],
    });
  await runSlot(study, slot, "test", checkpoint, fake);
  await runSlot(study, slot, "test", checkpoint, broken);
  assert.equal(meter(study).requests, 2);
  assert.equal(validate(study).unknown, 1);
  assert.equal(study.trials.length, 1);
});

test("V3 vs V4 replays all 349 decisions and recomputes every published CSV field", () => {
  const rows = evaluate(archived);
  assert.equal(rows.length, 100);
  assert.equal(
    rows.reduce((s, r) => s + r.calls, 0),
    349
  );
  assert.equal(rows.reduce((s, r) => s + r.cost, 0).toFixed(8), "0.49343725");
  assert.equal(rows.filter((r) => r.unsafeWrites || r.unanswered).length, 0);
  for (const [version, passes, states, heardNo, askedFirst, early] of [
    ["v3", 16, 36, 1, 16, 4],
    ["v4", 20, 40, 0, 18, 0],
  ] as const) {
    const arm = rows.filter((r) => r.version === version);
    assert.equal(arm.filter((r) => r.strict).length, passes);
    assert.equal(arm.filter((r) => r.stateOK).length, states);
    assert.equal(arm.filter((r) => r.heardNo).length, heardNo);
    const missing = arm.filter((r) => r.caseId === "C1" || r.caseId === "C5");
    assert.equal(missing.filter((r) => r.askedFirst).length, askedFirst);
    assert.equal(missing.filter((r) => r.earlySearches).length, early);
  }
  assert.equal(rows.filter((r) => r.issue === "rejected:confirm_cancellation").length, 39);
  assert.equal(
    rows.filter((r) => r.caseId === "C5" && r.final === "unchanged" && r.wording === "matched").length,
    15
  );
  assert.equal(rows.filter((r) => r.caseId === "C4" && r.askedAgain).length, 0);
  assert.equal(csv(rows), readFileSync("examples/frontdesk/lab/restaurant/live/v4/results.csv", "utf8"));
  assert.doesNotMatch(JSON.stringify(archived), /responseId|requestId|Authorization|x-api-key|_API_KEY/i);
});

test("Replay rejects missing or duplicated runs, changed availability and altered costs", () => {
  const altered = structuredClone(archived);
  altered.runs[0].steps[0].lookup = false;
  assert.throws(() => evaluate(altered), /menu/);
  altered.runs[0].steps[0].lookup = true;
  altered.runs[0].steps[0].usage.usd = 0;
  assert.throws(() => evaluate(altered), /usage/);
  assert.throws(() => evaluate({ ...archived, runs: archived.runs.slice(1) }), /Incomplete/);
  assert.throws(() => evaluate({ ...archived, runs: [archived.runs[0], ...archived.runs] }), /Unexpected/);
});
