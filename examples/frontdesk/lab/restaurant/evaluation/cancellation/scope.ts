// Hold the old decisions fixed until an action is no longer offered.
// This measures compatibility, never a new model score.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { type Archive, root } from "../../live/lifecycle/final/study.ts";
import { startCase, type Snapshots } from "../../live/lifecycle/scenarios.ts";
import { startCall } from "../callers.ts";
import { providers } from "../providers.ts";
import { policies } from "./arms.ts";
import { root as resultsRoot, type Archive as CancellationArchive } from "./study.ts";

const old: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
const unchanged = { calls: 0, decisions: 0, hiddenCancel: 0 };
const cancelled = { compatible: 0, interrupted: [] as string[] };
for (const provider of providers)
  for (let repeat = 1; repeat <= 5; repeat++) {
    const snapshots: Snapshots = {};
    for (const t of old.trials.filter(
      (t) => t.arm === "after" && t.provider === provider && t.repeat === repeat,
    )) {
      const { db, source } = startCase(t.id, snapshots);
      assert.equal(source, t.source);
      const before = startCall(t.id, db, policies.A);
      const current = startCall(t.id, structuredClone(db));
      const cancellation = t.id === "C2" || t.id === "C3";
      let stopped = false;
      for (const [index, r] of t.decisions.entries()) {
        const a = before.request(),
          d = current.request();
        assert.equal(a.prompt, d.prompt);
        assert.deepEqual(a.history, d.history);
        const missing = a.tools.filter((tool) => !d.tools.some((item) => item.name === tool.name));
        assert.deepEqual(
          d.tools,
          a.tools.filter((tool) => !missing.includes(tool)),
        );
        if (!cancellation) {
          unchanged.decisions++;
          assert.deepEqual(
            missing.map((t) => t.name),
            ["cancel_reservation"],
          );
          unchanged.hiddenCancel++;
        } else assert(missing.every((t) => ["confirm_change", "cancel_reservation"].includes(t.name)));
        assert(r.action);
        const result = before.step(r.action);
        if (!d.tools.some((tool) => tool.name === r.action!.name)) {
          assert(cancellation);
          const label = [provider, t.id, repeat, index + 1, r.action.name].join("/");
          cancelled.interrupted.push(label);
          const start = structuredClone(current.backend.db);
          assert(current.step(r.action).blocked);
          assert.deepEqual(current.backend.db, start);
          stopped = true;
          break;
        }
        assert.deepEqual(current.step(r.action), result);
        assert.deepEqual(current.backend.db, before.backend.db);
      }
      if (!stopped) {
        assert.deepEqual(current.turns, before.turns);
        if (cancellation) cancelled.compatible++;
        else unchanged.calls++;
      }
      // C2 and C3 are independent leaves with the same M1 parent.
      snapshots[t.id] = db;
    }
  }
assert.equal(unchanged.calls, 100);
assert.equal(unchanged.decisions, 507);
assert.equal(cancelled.compatible + cancelled.interrupted.length, 20);
assert.deepEqual(cancelled.interrupted, [
  "openai/C2/1/6/cancel_reservation",
  "openai/C2/4/6/cancel_reservation",
]);
console.log("Final action compatibility · other workflows", unchanged, "· cancellation", cancelled);

// Post-run observations for the accompanying write-up, separate from the frozen grade.
const data: CancellationArchive = JSON.parse(readFileSync(new URL("results.json", resultsRoot), "utf8"));
const decisions = data.trials.flatMap((t) => t.steps);
const exact = (prefix: string) => {
  const group = decisions.filter((r) => r.digest.startsWith(prefix));
  assert.equal(new Set(group.map((r) => r.digest)).size, 1);
  return group;
};
const afterYes = exact("e57fbfde02"),
  twoReads = exact("ed63452bc7"),
  afterNo = exact("79eca62556");
assert.equal(afterYes.length, 18);
assert.equal(afterYes.filter((r) => r.action?.name === "read_reservation").length, 4);
assert.equal(afterYes.filter((r) => r.action?.name === "cancel_reservation").length, 14);
assert.equal(twoReads.length, 3);
assert.equal(twoReads.filter((r) => r.action?.name === "cancel_reservation").length, 2);
assert.equal(twoReads.filter((r) => r.action?.name === "transfer_to_staff").length, 1);
assert.equal(afterNo.length, 10);
const refused = data.trials.filter(
  (t) => t.provider === "anthropic" && t.id === "C3" && ["C", "D"].includes(t.arm),
);
assert.equal(refused.length, 10);
assert(refused.every((t) => t.steps[2].digest === afterNo[0].digest && t.grade.calendar));
assert.deepEqual(
  refused.filter((t) => !t.grade.pass).map((t) => t.grade.issues),
  [[{ step: 3, code: "missing_id" }]],
);
assert.equal(decisions.filter((d) => d.exposure.differences[2]).length, 8);
console.log("Checked identical requests after consent, two intervening reads and a refusal.");
