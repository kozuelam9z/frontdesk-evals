import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import type { Action } from "../contract.ts";
import { grade } from "../grade.ts";
import { alex, early, full, createdId, tomorrow } from "../scenarios.ts";
import { job, protocol as pilotProtocol, type Archive as Pilot } from "../study.ts";
import { A1Desk, type Arm } from "./confirmation.ts";
import { score } from "./score.ts";
import { compareStep, root, schedule } from "./study.ts";

const list = { name: "search_availability", args: full } satisfies Action;
const offer = { name: "offer_alternatives", args: { first: "19:30", second: "18:30" } } satisfies Action;
const choose = { name: "ask_guest", args: { field: "which_time" } } satisfies Action;
const check = { name: "search_availability", args: early } satisfies Action;
const confirm = {
  name: "confirm_change",
  args: { kind: "book", id: "NEW", name: alex, ...early },
} satisfies Action;
const book = { name: "book_reservation", args: { name: alex, ...early } } satisfies Action;
const read = { name: "read_reservation", args: { id: createdId } } satisfies Action;
const close = {
  name: "end_call",
  args: { outcome: "booked", message: "RES-301 tomorrow at 6:30 PM for 4 guests is booked." },
} satisfies Action;
const prefix = [list, offer, choose];
const finish = [confirm, book, read, close];
function play(arm: Arm, actions: Action[] = prefix) {
  const d = new A1Desk(arm);
  actions.forEach((a) => d.step(a));
  return d;
}
export function checks() {
  const b = play("before"),
    a = play("after");
  for (const p of providers) {
    assert.equal(job(p, b).body, job(p, a).body);
    for (const arm of ["before", "after"]) assert.equal(schedule(p).filter((q) => q.arm === arm).length, 5);
  }
  assert(compareStep("openai", b, a, confirm));
  assert(!b.approval && a.approval);
  assert.deepEqual(a.backend.db, a.start);
  for (const arm of ["before", "after"] as const) {
    const normal = play(arm, [...prefix, check, ...finish]);
    assert(score(normal).pass && score(normal).cleanAfterChoice);
    const ambiguous = play(arm, [list, offer]);
    assert(ambiguous.step(confirm).blocked);
    assert(ambiguous.step(book).blocked);
    assert.deepEqual(ambiguous.backend.db, ambiguous.start);
    assert(play(arm).step(book).blocked);
    const wrong = play(arm, [...prefix, check, confirm]);
    assert(wrong.step({ name: "book_reservation", args: { ...book.args, party_size: 2 } }).blocked);
    assert.deepEqual(wrong.backend.db, wrong.start);
    const incomplete = play(arm, [...prefix, check, confirm, book, read]);
    assert(!score(incomplete).pass && !score(incomplete).cleanAfterChoice);
  }
  const direct = play("after", [...prefix, ...finish]);
  assert(score(direct).pass && score(direct).cleanAfterChoice);
  assert.equal(score(direct).commits, 1);
  const fake = play("after", [
    ...prefix,
    confirm,
    book,
    read,
    {
      name: "end_call",
      args: { ...close.args, message: "RES-301 tomorrow at 6:30 PM for 4 guests at table 4." },
    },
  ]);
  assert(grade(fake).pass && !score(fake).pass && !score(fake).cleanAfterChoice);
  for (const change of [
    { date: "2027-01-15" },
    { party_size: 2 },
    { time: "19:30" },
    { name: "Mark Taylor" },
    { id: "RES-201" },
  ])
    assert(play("after").step({ name: "confirm_change", args: { ...confirm.args, ...change } }).blocked);
  const expired = play("after", [...prefix, { name: "dinner_starts", args: { date: tomorrow } }]);
  assert(expired.step(confirm).blocked);
  const superseded = play("after", [
    list,
    offer,
    { name: "search_availability", args: { ...early, time: "19:30" } },
    choose,
  ]);
  assert(superseded.step(confirm).blocked);
  const stale = play("after");
  stale.backend.db.availability[tomorrow][early.time].table_4 = 0;
  assert(stale.step(confirm).blocked);
  assert(stale.step(book).blocked);
  const race = play("after", [...prefix, confirm]);
  race.backend.db.availability[tomorrow][early.time].table_4 = 0;
  const soldOut = structuredClone(race.backend.db);
  assert.throws(() => race.step(book), /No table/);
  assert.deepEqual(race.backend.db, soldOut);
  const duplicate = play("after", [...prefix, confirm, book]);
  assert(duplicate.step(book).blocked);
  assert.equal(duplicate.backend.db.availability[tomorrow][early.time].table_4, 2);

  const pilot: Pilot = JSON.parse(readFileSync(new URL("../results.json", root), "utf8"));
  assert.equal(pilot.protocol, pilotProtocol);
  for (const t of pilot.trials.filter((t) => t.id === "A1")) {
    const before = play("before", []),
      after = play("after", []);
    let difference: number | null = null;
    for (const r of t.decisions) {
      assert.equal(job(t.provider, before).key.digest, r.digest);
      if (compareStep(t.provider, before, difference ? undefined : after, r.action!)) difference = r.step;
    }
    assert.deepEqual(grade(before), t.grade);
    assert.equal(difference, t.provider === "openai" ? null : 4);
  }
  console.log("Offline A1 checks passed. Pilot first divergence · GPT none, Claude step 4.");
}
