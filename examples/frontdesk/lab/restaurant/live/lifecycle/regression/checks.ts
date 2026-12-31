import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Archive as Pilot } from "../study.ts";
import type { Archive as Output } from "../output/study.ts";
import { grade } from "../grade.ts";
import { Desk } from "../desk.ts";
import { visibleResult } from "../output/view.ts";
import { startCase, type Snapshots } from "../scenarios.ts";
import { providers } from "../../providers.ts";
import { ReleaseDesk, request } from "./release.ts";
import { root, evaluate, cap } from "./study.ts";
import { canSend } from "./collect.ts";
export function checks() {
  const prior: Pilot = JSON.parse(readFileSync(new URL("../results.json", root), "utf8"));
  const output: Output = JSON.parse(readFileSync(new URL("../output/results.json", root), "utf8"));
  const after = output.trials.filter((t) => t.arm === "after");
  assert.equal(prior.trials.length, 24);
  assert.equal(after.length, 10);
  for (const p of providers) {
    const snaps: Snapshots = {};
    for (const t of prior.trials.filter((t) => t.provider === p)) {
      const { db } = startCase(t.id, snaps);
      const old = new Desk(t.id, db),
        next = new ReleaseDesk(t.id, structuredClone(db));
      for (const r of t.decisions) {
        assert.equal(request(p, old, "before").key.digest, r.digest);
        old.step(r.action!);
        if (t.id !== "A1") {
          request(p, next, "after");
          assert.deepEqual(next.step(r.action!), old.turns.at(-1)!.result);
        }
      }
      assert.deepEqual(grade(old), t.grade);
      if (t.id !== "A1") assert.deepEqual(next.backend.db, old.backend.db);
      snaps[t.id] = db;
    }
  }
  for (const t of after) {
    const d = new ReleaseDesk("A1", startCase("A1", {}).db);
    for (const [i, r] of t.decisions.entries()) {
      assert.equal(request(t.provider, d, "after").key.digest, r.digest);
      assert.deepEqual(visibleResult(d.step(r.action!), "after"), t.results[i]);
    }
    assert.equal(evaluate(d).pass, t.grade.pass);
  }
  assert(canSend(9.96, 0, 0));
  assert(!canSend(9.97, 1, 0));
  assert(!canSend(0, 0, cap));
  assert(!canSend(0, 2, cap - 2));
  console.log(
    "Offline · matched 24 pilot and 10 integrated histories. Same-action checks passed on the other 22 pilot calls.",
  );
}
