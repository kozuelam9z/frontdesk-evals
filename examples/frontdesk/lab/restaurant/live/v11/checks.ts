import { test } from "node:test";
import assert from "node:assert/strict";
import { providers, config } from "../providers";
import type { Action, Event } from "../protocol";
import { session as v10 } from "../v10/study";
import {
  arms,
  collect,
  fresh,
  preflight,
  session,
  slots,
  suppliedFullName,
  validate,
  type Slot,
} from "./study";

const name: Action = { name: "ask_guest", args: { field: "full_name" } };
const details: Action = { name: "ask_guest", args: { field: "time_and_party" } };
const find: Action = { name: "lookup_reservations", args: { name: "Mark Taylor" } };
const confirm: Action = { name: "confirm_cancellation", args: { id: "RES-201" } };
const cancel: Action = { name: "cancel_reservation", args: { id: "RES-201" } };
type Call = ReturnType<typeof session>;
function step(s: Call, action: Action) {
  s.sim.apply({ action }, s.next().offered);
}
const slot: Slot = { provider: "openai", caseId: "C2", repeat: 1, arm: "afterName" };

test("V11 compares 40 fresh calls in balanced blocks with the V10 written opening", () => {
  preflight();
  assert.equal(fresh().budgetUSD, 9);
  assert.equal(fresh().maxRequests, 320);
  for (const p of providers) {
    const plan = slots.filter((s) => s.provider === p);
    for (const arm of arms) {
      assert.equal(plan.filter((s, i) => i % 2 === 0 && s.arm === arm).length, 5);
      for (const caseId of ["C2", "C3"]) {
        assert.deepEqual(
          plan.filter((s) => s.arm === arm && s.caseId === caseId).map((s) => s.repeat),
          [1, 2, 3, 4, 5]
        );
        const s = { ...slot, provider: p, caseId };
        assert.equal(
          session({ ...s, arm: "immediate" }).next().body,
          v10({ ...s, arm: "with" }).next().body
        );
      }
    }
  }
});
test("V11 removes only lookup until a full-name reply. Menus, both payloads, and consent then match", () => {
  for (const provider of providers)
    for (const caseId of ["C2", "C3"]) {
      const pair = arms.map((arm) => session({ ...slot, arm, provider, caseId }));
      for (const a of [details, name]) {
        const [left, right] = pair.map((s) => s.next());
        const body = JSON.parse(left.body);
        body.tools = body.tools.filter((t: { name: string }) => t.name !== "lookup_reservations");
        assert.equal(JSON.stringify(body), right.body);
        assert.doesNotMatch(right.body, /Mark Taylor|Yes, please go ahead|No, please keep/);
        assert.ok(!right.offered.includes("lookup_reservations"));
        for (const s of pair) step(s, a);
      }
      const verification: Action[] = [find, confirm];
      for (const a of verification) {
        const [l, r] = pair.map((s) => s.next());
        assert.equal(l.body, r.body);
        assert.ok(r.offered.includes("lookup_reservations"));
        assert.equal(r.offered.includes("confirm_cancellation"), a.name === "confirm_cancellation");
        assert.ok(!r.offered.includes("cancel_reservation"));
        for (const s of pair) step(s, a);
      }
      assert.equal(pair[0].next().body, pair[1].next().body);
      for (const s of pair) {
        assert.equal(s.next().offered.includes("cancel_reservation"), caseId === "C2");
        if (caseId === "C2") {
          step(s, cancel);
          assert.ok(!s.next().offered.includes("cancel_reservation"));
          step(s, {
            name: "end_call",
            args: { outcome: "cancelled", message: "Cancelled your table for 2 at 6:30 PM." },
          });
        } else
          step(s, {
            name: "end_call",
            args: { outcome: "unchanged", message: "Your reservation remains unchanged." },
          });
        assert.equal(s.sim.grade().status, "pass");
      }
    }
});
test("V11 rejects a guessed name, a failed question and a hidden lookup", () => {
  const q: Event = { tool: name, result: { ok: true } };
  assert.equal(suppliedFullName([q]), false);
  assert.equal(suppliedFullName([{ tool: find, result: { ok: true } }, { caller: "Mark Taylor." }]), false);
  assert.equal(
    suppliedFullName([{ tool: name, result: { ok: false } }, { caller: "Mark Taylor." }]),
    false
  );
  assert.equal(suppliedFullName([q, { caller: "Taylor." }]), false);
  assert.equal(suppliedFullName([q, { caller: "Dana Reed." }]), true);
  const s = session(slot);
  step(s, find);
  assert.ok(s.sim.done);
  assert.equal(s.sim.grade().status, "miss");
  assert.equal(s.sim.trace.history.length, 1);
});
test("V11 sends five tools on the delayed path and skips completed slots on restart", async () => {
  const batch = fresh();
  let calls = 0;
  const transport: typeof fetch = async (_url, init) => {
    calls++;
    const body = JSON.parse(String(init?.body));
    assert.deepEqual(JSON.parse(body.input).conversation, [
      { caller: "Hi, I need to cancel the Taylor reservation for tonight." },
    ]);
    assert.equal(body.tools.length, 5);
    assert.ok(!body.tools.some((t: { name: string }) => t.name === "lookup_reservations"));
    return Response.json({
      model: config.openai.model,
      id: "fixture",
      status: "completed",
      usage: { input_tokens: 40, output_tokens: 9 },
      output: [
        {
          type: "function_call",
          name: "end_call",
          arguments: JSON.stringify({ outcome: "staff", message: "Checking." }),
        },
      ],
    });
  };
  const run = () =>
    collect(
      batch,
      slot,
      "offline",
      () => {},
      () => false,
      transport
    );
  await run();
  validate(batch);
  await run();
  assert.equal(calls, 1);
  batch.trials[0].offered[0].push("lookup_reservations");
  assert.throws(() => validate(batch));
});
