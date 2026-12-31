import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { report, ledger, csv, type Evidence } from "./report";
const read = (path: string) => readFileSync("examples/frontdesk/lab/restaurant/live/v10/" + path, "utf8");
const saved: Evidence = JSON.parse(read("results.json"));

test("V10 recorded evidence, flagged closures and ledger reconcile offline", () => {
  const view = report(saved);
  assert.equal(view.responses, 216);
  assert.equal(view.estimated, 0.2747097);
  assert.equal(view.unknown, 0);
  assert.equal(view.runs.length, 40);
  assert.equal(view.pairs.length, 20);
  assert.equal(csv(view), read("results.csv"));
  assert.equal(ledger(saved, read("../v9/costs.csv")), read("costs.csv"));
  assert.deepEqual(
    [1, 3, null].map((step) => view.pairs.filter((p) => p.first === step).length),
    [2, 11, 7]
  );
  assert.equal(view.runs.filter((r) => r.automatic === "review" && r.reviewed === "pass").length, 6);
  assert.equal(view.runs.filter((t) => t.caseId === "C3" && t.attempts).length, 0);
  for (const arm of ["with", "without"]) {
    const runs = view.runs.filter((r) => r.arm === arm);
    assert.ok(
      runs.every(
        (t) => t.steps[0].offered.includes("lookup_reservations") && t.steps[0].offered.length === 6
      )
    );
    assert.deepEqual(
      [
        runs.filter((t) => t.first === "lookup_reservations(Taylor)").length,
        runs.filter((t) => t.reviewed === "pass").length,
        runs.filter((t) => t.earlyEnd).length,
      ],
      arm === "with" ? [18, 10, 10] : [20, 13, 6]
    );
  }
  const last = view.runs.find(
    (r) => r.provider === "openai" && r.arm === "without" && r.caseId === "C2" && r.repeat === 5
  )!;
  assert.equal(last.firstIssue, "protocol:Step limit");
  assert.ok(last.calendar && last.reached && last.committed === 1 && last.message === "");
  assert.equal(last.reviewed, "miss");
});

test("V10 rejects changed permissions, an altered cost and a duplicate slot", () => {
  const changed = structuredClone(saved);
  changed.trials[0].offered[0].pop();
  assert.throws(() => report(changed));
  const price = structuredClone(saved);
  price.trials[2].receipts[0].usage.usd = 1;
  assert.throws(() => report(price));
  const duplicate = structuredClone(saved);
  duplicate.trials[1] = duplicate.trials[0];
  assert.throws(() => report(duplicate));
});
