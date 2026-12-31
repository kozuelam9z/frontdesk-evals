import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { type Action } from "../contract.ts";
import { alex, createdId, early, full, tomorrow } from "../scenarios.ts";
import { ChoiceDesk } from "../ambiguity/guard.ts";
import { evaluate, protocol as previous, type Archive as Prior } from "../ambiguity/study.ts";
import { auditedJob, visibleResult } from "./view.ts";
import { root } from "./study.ts";

export function checks() {
  const prior: Prior = JSON.parse(readFileSync(new URL("../ambiguity/results.json", root), "utf8"));
  assert.equal(previous, prior.protocol);
  const baseline = prior.trials.filter((t) => t.arm === "after");
  assert.equal(baseline.length, 10);
  for (const t of baseline) {
    const d = new ChoiceDesk("after");
    for (const r of t.decisions) {
      assert.equal(auditedJob(t.provider, d, "before").key.digest, r.digest);
      if (r.action) d.step(r.action);
    }
    assert.deepEqual(evaluate(d, t.decisions.at(-1)?.invalid), t.grade);
  }
  const prefix: Action[] = [
    { name: "search_availability", args: full },
    { name: "offer_alternatives", args: { first: "19:30", second: "18:30" } },
    { name: "ask_guest", args: { field: "which_time" } },
    { name: "confirm_change", args: { id: "NEW", name: alex, kind: "book", ...early } },
    { name: "book_reservation", args: { name: alex, ...early } },
    { name: "read_reservation", args: { id: createdId } },
  ];
  for (const provider of providers) {
    const d = new ChoiceDesk("after");
    for (const [i, action] of prefix.entries()) {
      const before = auditedJob(provider, d, "before");
      const after = auditedJob(provider, d, "after");
      assert.equal(before.body === after.body, i === 0);
      assert.equal(before.exposure.shown, i === 0 ? 0 : 2);
      assert.equal(after.exposure.shown, 0);
      assert(!after.body.includes("table_4"));
      assert.equal(
        d.menu().some((t) => t.name === "confirm_change"),
        i !== 2,
      );
      d.step(action);
    }
    const raw = structuredClone(d.turns);
    const control = auditedJob(provider, d, "before"),
      filtered = auditedJob(provider, d, "after");
    assert.equal(control.exposure.shown, 3);
    assert.equal(filtered.exposure.fields, 4); // sold out null, two options, final read
    assert(!filtered.body.includes("table_4"));
    assert.deepEqual(d.turns, raw);
    assert.equal(d.backend.db.reservations[createdId].table, "table_4");
    assert.equal(d.backend.db.availability[tomorrow][early.time].table_4, 2);
    const finish: Action = {
      name: "end_call",
      args: { outcome: "booked", message: "RES-301 tomorrow at 6:30 PM for 4 guests at table 4." },
    };
    d.step(finish);
    assert(evaluate(d).automatic && evaluate(d).tableNumber && !evaluate(d).pass);
  }
  const desk = new ChoiceDesk("after");
  const result: Record<string, unknown> = desk.step({ name: "search_availability", args: early });
  assert.equal(result.table, "table_4");
  const view = visibleResult(result, "after");
  assert(!Object.hasOwn(view, "table") && view.party_size === 4 && view.available === true);
  assert.equal(result.table, "table_4");
  const ownWords = {
    caller: "Is that table_4?",
    reservation: { table: "table_2", party_size: 2, time: "18:30" },
  };
  assert.deepEqual(visibleResult(ownWords, "after"), {
    caller: ownWords.caller,
    reservation: { party_size: 2, time: "18:30" },
  });
  const bypass = new ChoiceDesk("after");
  for (const tool of prefix.slice(0, 2)) bypass.step(tool);
  assert(bypass.step(prefix[3]).blocked);
  assert(bypass.step(prefix[4]).blocked);
  assert.deepEqual(bypass.start, bypass.backend.db);
  console.log("A1 output checks passed. New Before matched all ten previous After histories.");
}
