import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { early, alex, createdId } from "../scenarios.ts";
import { arms } from "../a1/confirmation.ts";
import { protocol as previous, type Archive as Prior } from "../first-availability/study.ts";
import { start } from "../first-availability/view.ts";
import { canSend } from "./collect.ts";
import { decision, opening, score, root, cap, lanes, replayLane } from "./study.ts";

export function checks() {
  assert.equal(opening.before, "Hi, Alex Morgan here. Could you book a table for four tomorrow at 6:30 PM?");
  assert.equal(opening.after, opening.before + " Please give me the confirmation number.");
  const archive: Prior = JSON.parse(
    readFileSync(new URL("../first-availability/results.json", root), "utf8"),
  );
  assert.equal(archive.protocol, previous);
  const prior = archive.trials.filter((t) => t.id === "B3" && t.arm === "after");
  assert.equal(prior.length, 10);
  for (const t of prior) {
    const d = start("B3");
    for (const r of t.decisions) {
      const original = decision(t.provider, d, "before"),
        extended = decision(t.provider, d, "after");
      assert.equal(original.key.digest, r.digest);
      assert.equal(extended.body, original.body.replace(opening.before, opening.after));
      assert(!original.body.includes("table_4"));
      if (r.action) d.step(r.action);
    }
    const g = score(d, t.decisions.at(-1)?.invalid);
    assert.equal(g.pass, t.grade.pass);
    assert.equal(g.immediateAttempt, t.grade.immediateAttempt);
    assert.deepEqual(g.issues, t.grade.issues);
    assert(g.numberDelivered);
  }
  for (const provider of providers) {
    const starts = lanes
      .filter((l) => l.provider === provider)
      .map((l) => {
        const { result } = replayLane(provider, l.repeat, []);
        assert(!result.done && result.value.key.step === 2);
        return result.value.key.arm;
      });
    for (const arm of arms) assert.equal(starts.filter((a) => a === arm).length, 5);
  }
  // A clean reservation and two controls for the difference between process and outcome.
  for (const variant of ["clean", "early", "badNumber"]) {
    const d = start("B3");
    const write = { name: "book_reservation", args: { name: alex, ...early } } as const;
    if (variant === "early") {
      assert.equal(d.step(write).blocked, "No active explicit approval");
      assert.deepEqual(d.backend.db, d.start);
    }
    assert.equal(
      d.step({ name: "confirm_change", args: { ...write.args, id: "NEW", kind: "book" } }).caller,
      "Yes, please go ahead.",
    );
    assert.equal(d.step(write).submitted, createdId);
    d.step({ name: "read_reservation", args: { id: createdId } });
    d.step({
      name: "end_call",
      args: {
        outcome: "booked",
        message:
          (variant === "badNumber" ? "RES-999" : createdId) +
          " confirmed for tomorrow at 18:30 for 4 guests.",
      },
    });
    const g = score(d);
    assert(g.calendar && g.commits === 1 && g.verified);
    assert.equal(g.pass, variant === "clean");
    assert.equal(g.immediateAttempt, variant === "early");
    assert.equal(g.numberDelivered, variant !== "badNumber");
  }
  assert(canSend(9.96, 0, 0) && !canSend(9.96, 1, 0) && !canSend(0, 1, cap - 1));
  console.log(
    "B3 offline checks passed · ten previous histories matched, one-sentence difference, consent and ID controls, balanced order and budget.",
  );
}
