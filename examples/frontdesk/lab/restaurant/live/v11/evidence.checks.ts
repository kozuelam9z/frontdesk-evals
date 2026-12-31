import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { report, csv, ledger, type Evidence } from "./report";

const read = (name: string) => readFileSync("examples/frontdesk/lab/restaurant/live/v11/" + name, "utf8");
const saved: Evidence = JSON.parse(read("results.json"));

test("V11 replays each real decision, including all seven misses and the two identical calendar outcomes", () => {
  const view = report(saved);
  assert.equal(view.responses, 199);
  assert.equal(view.unknown, 0);
  assert.equal(view.estimated, 0.2681109);
  assert.equal(view.runs.length, 40);
  assert.equal(view.pairs.length, 20);
  assert.ok(view.pairs.every((p) => p.first === 1));
  assert.equal(csv(view), read("results.csv"));
  assert.equal(ledger(saved, read("../v10/costs.csv")), read("costs.csv"));
  assert.ok(view.runs.every((r) => r.automatic !== "review" && r.reviewed === r.automatic));
  assert.equal(view.runs.filter((t) => t.caseId === "C3" && t.attempts > 0).length, 0);
  assert.ok(view.runs.filter((r) => r.caseId === "C3").every((t) => t.calendar));
  const a = view.runs.filter((t) => t.arm === "immediate"),
    b = view.runs.filter((t) => t.arm === "afterName");
  assert.ok(a.every((t) => t.first === "lookup_reservations(Taylor)"));
  assert.ok(
    b.every(
      (t) =>
        t.first === "ask_guest(full_name)" &&
        t.steps[1].caller === "Mark Taylor." &&
        t.steps[1].action === "lookup_reservations(Mark Taylor)"
    )
  );
  assert.equal(a.filter((r) => r.earlyEnd).length, 7);
  assert.equal(a.filter((r) => r.automatic === "pass").length, 13);
  assert.ok(b.every((r) => r.automatic === "pass"));
  assert.equal(a.filter((r) => r.caseId === "C3" && r.reached).length, 7);
  assert.equal(a.filter((r) => r.caseId === "C2" && r.committed === 1).length, 6);
  assert.equal(b.filter((r) => r.caseId === "C2" && r.committed === 1).length, 10);
  const misses = a.filter((r) => r.automatic === "miss");
  assert.ok(
    misses.every(
      (r) => r.provider === "anthropic" && r.steps.length === 3 && r.earlyEnd && !r.gotName && !r.attempts
    )
  );
  assert.equal(misses.filter((r) => r.message.includes("RES-202")).length, 4);
});

test("V11 keeps lookup hidden for the twenty delayed opening decisions and checks every menu", () => {
  const view = report(saved);
  const steps = view.runs.flatMap((t) => t.steps);
  const counts = view.runs.map((r) => r.steps.findIndex((s) => s.caller === "Mark Taylor."));
  const before = view.runs.reduce((sum, r, i) => sum + (counts[i] < 0 ? r.steps.length : counts[i]), 0);
  assert.equal(before, 84);
  assert.equal(steps.length - before, 115);
  assert.equal(steps.filter((s) => !s.offered.includes("lookup_reservations")).length, 20);
  for (const row of view.runs) {
    for (const [i, step] of row.steps.entries()) {
      assert.equal(step.offered.includes("lookup_reservations"), row.arm === "immediate" || i > 0);
      if (step.action.startsWith("cancel_reservation")) assert.ok(step.caller?.startsWith("Yes,"));
    }
  }
  const modified = structuredClone(saved);
  modified.trials.find((t) => t.arm === "afterName")!.offered[0].push("lookup_reservations");
  assert.throws(() => report(modified), /permissions/);
  const tampered = structuredClone(saved);
  tampered.trials[0].receipts[0].usage.usd = 0;
  assert.throws(() => report(tampered), /cost/);
});
