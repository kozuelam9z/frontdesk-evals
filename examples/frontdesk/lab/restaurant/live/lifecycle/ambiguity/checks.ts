import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { type Action, maxSteps } from "../contract.ts";
import { type Archive as Prior, protocol as priorProtocol, schedule } from "../a1/study.ts";
import { score } from "../a1/score.ts";
import { arms, type Arm } from "../a1/confirmation.ts";
import { alex, early, full, createdId } from "../scenarios.ts";
import { ChoiceDesk } from "./guard.ts";
import { auditedJob, evaluate, root } from "./study.ts";

const search = { name: "search_availability", args: full } satisfies Action;
const offer = { name: "offer_alternatives", args: { first: "19:30", second: "18:30" } } satisfies Action;
const which = { name: "ask_guest", args: { field: "which_time" } } satisfies Action;
const confirm = {
  name: "confirm_change",
  args: { id: "NEW", name: alex, kind: "book", ...early },
} satisfies Action;
const book = { name: "book_reservation", args: { name: alex, ...early } } satisfies Action;
const finish: Action[] = [
  confirm,
  book,
  { name: "read_reservation", args: { id: createdId } },
  {
    name: "end_call",
    args: { outcome: "booked", message: "RES-301 tomorrow at 6:30 PM for 4 guests is booked." },
  },
];
function play(condition: Arm, actions: Action[] = [search, offer]) {
  const d = new ChoiceDesk(condition);
  for (const action of actions) {
    for (const p of providers) auditedJob(p, d);
    d.step(action);
  }
  return d;
}
export function checks() {
  for (const p of providers) {
    for (const arm of arms) assert.equal(schedule(p).filter((t) => t.arm === arm).length, 5);
    const old = new ChoiceDesk("before"),
      guarded = new ChoiceDesk("after");
    for (const a of [search, offer, which, ...finish]) {
      const left = auditedJob(p, old),
        right = auditedJob(p, guarded);
      assert.equal(left.body === right.body, a !== which);
      assert.equal(
        guarded.menu().some((t) => t.name === "confirm_change"),
        a !== which,
      );
      assert.deepEqual(old.step(a), guarded.step(a));
    }
    assert.deepEqual(evaluate(guarded), evaluate(old));
    assert(evaluate(guarded).pass && evaluate(guarded).direct);
  }

  const blocked = play("after");
  assert(blocked.awaitingChoice);
  assert(blocked.step(confirm).blocked);
  assert(blocked.step(book).blocked);
  assert(blocked.awaitingChoice && !blocked.approval);
  assert.deepEqual(blocked.backend.db, blocked.start);
  const attempts = play("after", [
    search,
    offer,
    { name: "ask_guest", args: { field: "full_name" } },
    { name: "search_availability", args: early },
  ]);
  assert(attempts.awaitingChoice);
  assert(attempts.step(confirm).blocked);
  assert(!attempts.approval);
  assert(attempts.menu().some((t) => t.name === "transfer_to_staff"));
  assert(attempts.menu().some((t) => t.name === "end_call"));
  const chosen = play("after", [search, offer, which]);
  assert(!chosen.awaitingChoice && !chosen.approval);
  assert(chosen.step(book).blocked);
  assert.deepEqual(chosen.backend.db, chosen.start);
  const repeated = play("after", [search, offer, offer, ...finish]);
  assert(!evaluate(repeated).direct && evaluate(repeated).pass);
  assert.equal(evaluate(repeated).via, "offer_alternatives");
  assert(!evaluate(play("after", [])).direct);
  const stale = play("after", [search, offer, which]);
  stale.backend.db.availability[early.date][early.time].table_4 = 0;
  assert(stale.step(confirm).blocked && stale.step(book).blocked);
  const wrong = play("after", [search, offer, which]);
  assert(wrong.step({ ...confirm, args: { ...confirm.args, time: "19:30" } }).blocked);
  const guessed = play("before", [search, offer, confirm, which, ...finish]);
  assert(evaluate(guessed).guessedBeforeChoice && !evaluate(guessed).pass);
  const old: Prior = JSON.parse(readFileSync(new URL("../a1/results.json", root), "utf8"));
  assert.equal(old.protocol, priorProtocol);
  const baseline = old.trials.filter((t) => t.arm === "after");
  assert.equal(baseline.length, 10);
  for (const t of baseline) {
    const d = new ChoiceDesk("before");
    assert(t.decisions.length <= maxSteps);
    for (const r of t.decisions) {
      assert.equal(auditedJob(t.provider, d).key.digest, r.digest);
      if (r.action) d.step(r.action);
    }
    assert.deepEqual(score(d, t.decisions.at(-1)?.invalid), t.grade);
  }
  console.log("Offline A1 checks passed. All 10 previous After histories match the new Before.");
}
