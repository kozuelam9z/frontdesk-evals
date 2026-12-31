import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { alex, early, createdId } from "../scenarios.ts";
import { start } from "../first-availability/view.ts";
import { protocol as previous, opening, score, type Archive as Prior } from "../confirmation-number/study.ts";
import { root, cap, decision, replayLane } from "./study.ts";
import { canSend } from "./collect.ts";
import { bookingMenu } from "./guard.ts";

const confirm = { name: "confirm_change", args: { kind: "book", id: "NEW", name: alex, ...early } } as const;
const book = { name: "book_reservation", args: { name: alex, ...early } } as const;
const visible = (d: ReturnType<typeof start>) => bookingMenu(d).some((t) => t.name === "book_reservation");
export function checks() {
  const saved: Prior = JSON.parse(readFileSync(new URL("../confirmation-number/results.json", root), "utf8"));
  assert.equal(saved.protocol, previous);
  const prior = saved.trials.filter((t) => t.arm === "after");
  assert.equal(prior.length, 20);
  for (const t of prior) {
    const d = start("B3");
    assert.equal(t.caller, opening.after);
    for (const r of t.decisions) {
      const old = decision(t.provider, d, "before");
      const next = decision(t.provider, d, "after");
      assert.equal(old.key.digest, r.digest);
      assert.equal(old.body === next.body, !!d.approval);
      if (r.action) d.step(r.action);
    }
    assert.deepEqual(score(d, t.decisions.at(-1)?.invalid), t.grade);
  }
  for (const p of providers) {
    let first = 0;
    for (let i = 1; i <= 10; i++) {
      const { result } = replayLane(p, i, []);
      assert(!result.done && result.value.key.step === 2);
      if (result.value.key.arm === "before") first++;
    }
    assert.equal(first, 5);
    const d = start("B3");
    const check = (allowed: boolean) => {
      const a = decision(p, d, "after"),
        b = decision(p, d, "before");
      assert.equal(a.access.visible, allowed);
      assert.equal(a.access.toolCount, b.access.toolCount - Number(!allowed));
      assert.equal(a.body === b.body, allowed);
    };
    check(false);
    // A direct request bypassing the model menu must still be rejected.
    assert.equal(d.step(book).blocked, "No active explicit approval");
    assert.deepEqual(d.backend.db, d.start);
    assert(d.step({ ...confirm, args: { ...confirm.args, party_size: 3 } }).blocked);
    check(false);
    assert.equal(d.step(confirm).caller, "Yes, please go ahead.");
    check(true);
    assert.equal(d.step(book).submitted, createdId);
    check(false);
    assert(d.step(book).blocked);
    assert(d.step({ name: "read_reservation", args: { id: createdId } }).reservation);
    check(false);
    const g = score(d);
    assert(g.calendar && g.verified && g.commits === 1);
  }

  for (const change of ["time", "transfer", "wrong arguments"]) {
    const d = start("B3");
    d.step(confirm);
    assert(visible(d));
    if (change === "time") d.step({ name: "search_availability", args: { ...early, time: "20:00" } });
    if (change === "transfer")
      d.step({ name: "transfer_to_staff", args: { summary: "Guest asked for staff." } });
    if (change === "wrong arguments")
      assert(d.step({ ...book, args: { ...book.args, party_size: 3 } }).blocked);
    assert(!visible(d));
    assert(d.step(book).blocked);
    assert.deepEqual(d.backend.db, d.start);
  }
  assert(canSend(9.96, 0, 0) && !canSend(9.96, 1, 0) && !canSend(0, 1, cap - 1));
  console.log(
    "B3 consent checks passed · 20 previous paths matched, both tool menus, approval expiry, duplicate protection, order and budget checked.",
  );
}
