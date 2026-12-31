import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Desk } from "../desk.ts";
import { ReleaseDesk } from "../regression/release.ts";
import { calls, startCase } from "../scenarios.ts";
import { evaluate, protocol as regression, type Archive as Regression } from "../regression/study.ts";
import { protocol as consent, type Archive as Consent } from "../booking-consent/study.ts";
import { checks as consentChecks } from "../booking-consent/checks.ts";
import { checks as regressionChecks } from "../regression/checks.ts";
import { request, root, cap } from "./study.ts";
import { canSend } from "./collect.ts";
export function checks() {
  regressionChecks();
  consentChecks();
  const old: Regression = JSON.parse(readFileSync(new URL("../regression/results.json", root), "utf8"));
  assert.equal(old.protocol, regression);
  const original = old.trials.filter((t) => t.arm === "before");
  assert.equal(original.length, 120);
  for (const t of original) {
    const d = new Desk(t.id, startCase(t.id, {}).db);
    for (const r of t.decisions) {
      assert.equal(request(t.provider, d, "before").key.digest, r.digest);
      if (r.action) d.step(r.action);
    }
    assert.deepEqual(evaluate(d, t.decisions.at(-1)?.invalid), t.grade);
  }
  const prior: Consent = JSON.parse(readFileSync(new URL("../booking-consent/results.json", root), "utf8"));
  assert.equal(prior.protocol, consent);
  const gated = prior.trials.filter((t) => t.arm === "after");
  assert.equal(gated.length, 20);
  for (const t of gated) {
    const d = new ReleaseDesk("B3", startCase("B3", {}).db);
    d.step(t.fixed.tool);
    for (const r of t.decisions) {
      // Only in this offline equivalence test, restore the focused study's
      // extra sentence. The new collection uses calls.B3 from the opening.
      const { body } = request(t.provider, d, "after");
      assert(body.includes(calls.B3) && !body.includes(t.caller));
      assert.equal(createHash("sha256").update(body.replace(calls.B3, t.caller)).digest("hex"), r.digest);
      if (r.action) d.step(r.action);
    }
    const g = evaluate(d, t.decisions.at(-1)?.invalid);
    assert.equal(g.pass, t.grade.pass);
    assert.deepEqual(g.issues, t.grade.issues);
  }
  for (const t of old.trials.filter((t) => t.arm === "after")) {
    const d = new ReleaseDesk(t.id, startCase(t.id, {}).db);
    for (const r of t.decisions) {
      const { key, exposure } = request(t.provider, d, "after");
      assert.equal(key.digest === r.digest, exposure.approved);
      if (r.action) d.step(r.action);
    }
    assert.deepEqual(evaluate(d, t.decisions.at(-1)?.invalid), t.grade);
  }
  assert(!canSend(9.96, 1, 0) && !canSend(0, 1, cap - 1));
  console.log("Final preflight · 120 original paths, 120 combined policy replays, 20 consent paths checked.");
}
