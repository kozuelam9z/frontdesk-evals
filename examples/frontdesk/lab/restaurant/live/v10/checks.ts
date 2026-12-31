import { test } from "node:test";
import { session as voiceSession } from "../v9/study";
import assert from "node:assert/strict";
import { arms, fresh, preflight, session, slots, validate, collect, openings, type Run } from "./study";
import { config, providers, requestBody } from "../providers";
import { prompt } from "../v4/study";
import { menu } from "../v8/change";
import type { Action } from "../protocol";

test("V10 with the article reproduces the V9 written input through the first ambiguous lookup", () => {
  for (const provider of providers) {
    const slot = { provider, caseId: "C2", repeat: 1 };
    const v9 = voiceSession({ ...slot, arm: "text" });
    const v10 = session({ ...slot, arm: "with" });
    const path: Action[] = [
      { name: "lookup_reservations", args: { name: "Taylor" } },
      { name: "ask_guest", args: { field: "time_and_party" } },
    ];
    for (const action of path) {
      assert.equal(v9.next().body, v10.next().body);
      for (const s of [v9, v10]) s.sim.apply({ action }, s.next().offered);
    }
    assert.equal(v9.next().body, v10.next().body);
  }
});

test("V10 has 20 balanced pairs and only the opening article changes on both APIs", () => {
  preflight();
  assert.equal(fresh().budgetUSD, 9);
  assert.equal(fresh().maxRequests, 320);
  assert.equal(openings.with, "Hi, I need to cancel the Taylor reservation for tonight.");
  assert.equal(openings.without, "Hi, I need to cancel Taylor reservation for tonight.");
  for (const p of providers) {
    const planned = slots.filter((s) => s.provider === p);
    for (const arm of arms) {
      assert.equal(planned.filter((s, i) => i % 2 === 0 && s.arm === arm).length, 5);
      for (const c of ["C2", "C3"])
        assert.deepEqual(
          planned.filter((s) => s.caseId === c && s.arm === arm).map((s) => s.repeat),
          [1, 2, 3, 4, 5]
        );
    }
  }
});
test("V10 keeps lookup available in both groups, unlocks consent only after verification and never reveals a future answer", () => {
  const actions: Action[] = [
    { name: "lookup_reservations", args: { name: "Taylor" } },
    { name: "ask_guest", args: { field: "time_and_party" } },
    { name: "ask_guest", args: { field: "full_name" } },
    { name: "lookup_reservations", args: { name: "Mark Taylor" } },
    { name: "confirm_cancellation", args: { id: "RES-201" } },
  ];
  for (const provider of providers)
    for (const caseId of ["C2", "C3"]) {
      const pair = arms.map((arm) => session({ provider, caseId, repeat: 1, arm }));
      for (const [i, action] of actions.entries()) {
        const [a, b] = pair.map((s) => s.next());
        assert.equal(a.body.replace("cancel the Taylor", "cancel Taylor"), b.body);
        assert.equal(a.body, requestBody(provider, a.history, prompt, menu("v8", a.history)));
        assert.doesNotMatch(a.body, /Yes, please go ahead|No, please keep|"C[23]"/);
        assert.deepEqual(a.offered, b.offered);
        assert.equal(a.offered.includes("confirm_cancellation"), i === 4);
        assert.ok(a.offered.includes("lookup_reservations"));
        assert.ok(!a.offered.includes("cancel_reservation"));
        for (const s of pair) s.sim.apply({ action }, s.next().offered);
      }
      for (const s of pair) {
        assert.equal(s.next().offered.includes("cancel_reservation"), caseId === "C2");
        if (caseId === "C2") {
          s.sim.apply(
            { action: { name: "cancel_reservation", args: { id: "RES-201" } } },
            s.next().offered
          );
          assert.ok(!s.next().offered.includes("cancel_reservation"));
        }
        const args =
          caseId === "C2"
            ? { outcome: "cancelled" as const, message: "Cancelled your table for 2 at 6:30 PM." }
            : { outcome: "unchanged" as const, message: "It remains unchanged." };
        s.sim.apply({ action: { name: "end_call", args } }, s.next().offered);
        assert.equal(s.sim.grade().status, "pass");
      }
    }
});
test("V10 sends the controlled wording on the wire, preserves the original receipt and refuses to spend twice", async () => {
  const batch = fresh();
  let calls = 0;
  const slot = slots.find((t) => t.provider === "openai" && t.arm === "without")!;
  const mock: typeof fetch = async (_url, req) => {
    const body = JSON.parse(String(req?.body));
    assert.deepEqual(JSON.parse(body.input).conversation, [{ caller: openings.without }]);
    assert.ok(body.tools.some((t: { name: string }) => t.name === "lookup_reservations"));
    calls++;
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
      "test",
      () => {},
      () => false,
      mock
    );
  await run();
  validate(batch);
  await run();
  assert.equal(calls, 1);
  const old: Run = batch.trials[0];
  old.offered[0].pop();
  assert.throws(() => validate(batch));
  old.offered[0] = session(slot).next().offered;
  old.attempts = 320;
  await assert.rejects(
    collect(
      batch,
      slots.find((t) => t.arm === "with")!,
      "test",
      () => {},
      () => false,
      mock
    ),
    /budget/
  );
  assert.equal(calls, 1);
});
