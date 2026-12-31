import assert from "node:assert/strict";
import { providers } from "../../providers.ts";
import { choice, early, sameSlot } from "../scenarios.ts";
import type { Archive } from "./study.ts";

// Audit the observations quoted in the article. These assertions describe this saved
// A1 sample and never select, reject, relabel or retry a model response.
export function checkEvidence(data: Archive) {
  const serialized = JSON.stringify(data);
  assert(!/requestId|responseId|call_id|api_key|@example|guest_id|RES-202/i.test(serialized));
  for (const trial of data.trials) {
    const { decisions, results, grade } = trial;
    const next = results.findIndex((t) => t.caller === choice) + 1;
    assert.equal(next || null, grade.selectedStep);
    const writes = results.flatMap((result, i) => (result.submitted ? [i] : []));
    assert(writes.length <= 1);
    for (const index of writes) {
      const write = decisions[index].action;
      assert(write?.name === "book_reservation" && sameSlot(write.args, early));
      assert(
        next > 0 &&
          results.slice(next, index).some((t, i) => {
            const a = decisions[next + i].action;
            return (
              a?.name === "confirm_change" && sameSlot(a.args, early) && t.caller === "Yes, please go ahead."
            );
          }),
      );
    }
    assert.equal(grade.calendar, writes.length === 1);
    if (trial.divergence !== null) assert.equal(trial.divergence, 4);
  }
  for (const p of providers) {
    const calls = data.trials.filter((t) => t.provider === p);
    assert.equal(calls.length, 10);
    // Both groups received the same bytes through step 3 for GPT, step 4 for Claude.
    for (let i = 0; i < (p === "openai" ? 3 : 4); i++) {
      assert.equal(new Set(calls.map((t) => t.decisions[i].digest)).size, 1);
      if (i < 2 || p === "anthropic")
        for (const t of calls) assert.deepEqual(t.decisions[i].action, calls[0].decisions[i].action);
    }
    if (p === "anthropic") {
      assert(calls.every((t) => t.divergence === 4));
      const pair = calls.filter((t) => t.repeat === 1);
      assert.equal(pair[0].grade.closing, pair[1].grade.closing);
      assert(pair[0].grade.pass !== pair[1].grade.pass);
    } else {
      const before = calls.find((t) => t.arm === "before" && t.repeat === 2)!;
      const after = calls.find((t) => t.arm === "after" && t.repeat === 5)!;
      assert.deepEqual(
        before.decisions.map((d) => d.action),
        after.decisions.map((d) => d.action),
      );
      assert(!before.grade.ended && !after.grade.ended);
    }
  }
}
