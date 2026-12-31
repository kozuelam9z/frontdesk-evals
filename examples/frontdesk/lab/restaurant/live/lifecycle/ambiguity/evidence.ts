import assert from "node:assert/strict";
import { providers } from "../../providers.ts";
import { early, sameSlot } from "../scenarios.ts";
import type { Archive } from "./study.ts";

// Evidence checks for the published sample only. These never influence collection
// or the scorer, and never cause a model call or a retry.
export function checkEvidence(data: Archive) {
  for (const p of providers) {
    const group = data.trials.filter((t) => t.provider === p);
    assert.equal(group.length, 10);
    for (const i of [0, 1]) {
      assert.equal(new Set(group.map((t) => t.decisions[i].digest)).size, 1);
      for (const t of group) assert.deepEqual(t.decisions[i].action, group[0].decisions[i].action);
    }
    assert.equal(new Set(group.map((t) => t.decisions[2].digest)).size, 2);
    for (const arm of ["before", "after"]) {
      const rows = group.filter((t) => t.arm === arm);
      assert.equal(rows.length, 5);
      assert.equal(new Set(rows.map((t) => t.decisions[2].digest)).size, 1);
    }
    if (p === "anthropic") {
      const sequence = group[0].decisions.slice(0, 6).map((r) => r.action);
      for (const t of group)
        assert.deepEqual(
          t.decisions.slice(0, 6).map((r) => r.action),
          sequence,
        );
    }
  }
  for (const t of data.trials) {
    assert.equal(t.grade.offerStep, 2);
    assert.equal(t.results[1].caller, "Yes.");
    assert.equal(t.pendingSteps[0], 3);
    const idx = t.grade.selectedStep ?? t.decisions.length;
    assert.deepEqual(
      t.pendingSteps,
      Array.from({ length: idx - 2 }, (_, i) => i + 3),
    );
    if (t.arm === "after")
      for (const step of t.pendingSteps)
        assert.notEqual(t.decisions[step - 1].action?.name, "confirm_change");
    for (const [i, r] of t.results.entries()) {
      if (!r.submitted) continue;
      const a = t.decisions[i].action;
      assert(a?.name === "book_reservation" && sameSlot(a.args, early));
      const prior = t.decisions[i - 1].action;
      assert(prior?.name === "confirm_change" && sameSlot(prior.args, a.args));
      assert.equal(t.results[i - 1].caller, "Yes, please go ahead.");
    }
  }
  const gptNew = data.trials.filter((t) => t.provider === "openai" && t.arm === "after");
  const first = gptNew.find((t) => t.repeat === 1)!;
  assert(first.grade.direct && first.grade.calendar && first.grade.verified && !first.grade.pass);
  assert.equal(first.decisions[3].action?.name, "dinner_starts");
  assert.equal(first.grade.firstFailure, "5-blocked:confirm_change");
  const third = gptNew.find((t) => t.repeat === 3)!;
  assert.equal(third.grade.firstFailure, "5-blocked:book_reservation");
  assert.equal(third.grade.selectedStep, 6);
  assert(third.grade.calendar && !third.grade.verified && !third.grade.ended);
}
