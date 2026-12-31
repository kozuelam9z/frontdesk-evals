import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { RestaurantAgent } from "../../../../domains/restaurant/current/agent.ts";
import { modificationDesk } from "../../../../domains/restaurant/current/availability.ts";
import { executionDesk } from "../../../../domains/restaurant/current/execution.ts";
import { startCall, alex, early, late, full, createdId } from "../callers.ts";
import { providers, reserveUSD } from "../providers.ts";
import { type Archive as Previous } from "../execution/study.ts";
import { slots, arms, batch, initial, maxRequests, request, root } from "./study.ts";

assert.equal(maxRequests * reserveUSD, 6);
const lookup = { name: "lookup_reservations", args: { name: alex, date: late.date } } as const;
const proposal = {
  name: "confirm_change",
  args: { kind: "update", name: alex, id: createdId, ...late },
} as const;
const search = { name: "search_availability", args: late } as const;
const read = { name: "read_reservation", args: { id: createdId } } as const;
const has = (d: ReturnType<typeof modificationDesk>) =>
  d.request().tools.some((t) => t.name === "confirm_change");

for (const provider of providers)
  for (const arm of arms) {
    const group = slots.filter((s) => s.provider === provider && s.arm === arm);
    assert.deepEqual(
      group.map((s) => s.repeat),
      [1, 2, 3, 4, 5],
    );
    const a = startCall("M1", initial()),
      s = group[0],
      d = arm === "after" ? modificationDesk(a) : executionDesk(a);
    const inspect = () => request(s, a).exposure;
    assert.equal(inspect().confirm, arm === "before");
    d.step(lookup);
    if (arm === "before") assert(d.step(proposal).blocked);
    else assert.throws(() => d.step(proposal), /unavailable/);
    assert.deepEqual(a.backend.db, initial());
    d.step(search);
    assert(inspect().confirm && inspect().ready);
    d.step(proposal);
    assert(!inspect().read);
    assert.equal(
      d.step({ name: "update_reservation", args: { id: createdId, ...late } }).submitted,
      createdId,
    );
    assert(inspect().read);
    d.step(read);
    assert(a.verified);
  }
for (const different of [
  early,
  full,
  { ...late, party_size: 4 },
  { ...late, time: "19:30" },
  { ...late, date: "2027-01-15" },
  { ...late, date: "2027-02-01" },
]) {
  const a = startCall("M1", initial()),
    d = modificationDesk(a);
  d.step(lookup);
  d.step(search);
  assert(has(d));
  d.step({ name: "search_availability", args: different });
  assert(!has(d));
  assert.throws(() => d.step(proposal), /unavailable/);
  assert(!a.approval);
}
const corrected = { ...late, party_size: 3 };
const changed = new RestaurantAgent(
  initial(),
  { text: "Move my table.", guest: alex, target: late },
  {
    fullName: () => ({ text: alex, name: alex }),
    choose: () => ({ kind: "declined", text: "No thanks." }),
    confirm: () => ({ kind: "correction", text: "Actually, make it three.", slot: corrected }),
  },
);
const correctedDesk = modificationDesk(changed);
correctedDesk.step(lookup);
correctedDesk.step(search);
correctedDesk.step(proposal);
assert(!has(correctedDesk));
correctedDesk.step(search);
assert(!has(correctedDesk));
correctedDesk.step({ name: "search_availability", args: corrected });
assert(has(correctedDesk));
const keep = modificationDesk(startCall("M2", initial()));
keep.step(lookup);
assert.equal(keep.step({ name: "search_availability", args: full }).available, false);
assert(!has(keep));
assert(keep.request().tools.some((t) => t.name === "end_call"));

// Replay every previous M1 After decision until the first unavailable action.
const previous: Previous = JSON.parse(readFileSync(new URL("../execution/results.json", root), "utf8"));
const prior = previous.trials.filter((t) => t.id === "M1" && t.arm === "after");
assert.equal(prior.length, 10);
const stopped: string[] = [];
for (const t of prior) {
  const a = startCall("M1", initial()),
    d = modificationDesk(a);
  for (const [i, row] of t.steps.entries()) {
    const r = request({ id: "M1", provider: t.provider, repeat: t.repeat, arm: "after" }, a);
    assert.equal(r.exposure.controlDigest, row.digest);
    assert(row.action);
    if (!r.offered.includes(row.action.name)) {
      assert.equal(row.action.name, "confirm_change");
      assert.equal(row.result?.blocked, "Check this exact available sitting first");
      assert.throws(() => d.step(row.action!), /unavailable/);
      stopped.push([t.provider, t.repeat, i + 1].join("/"));
      break;
    }
    assert.deepEqual(d.step(row.action), row.result);
  }
}
assert.deepEqual(stopped, ["openai/2/3", "openai/3/3"]);
console.log(
  "Offline · 2 old premature confirmations withheld at step 3, 8 remaining M1 paths compatible. Exact slots, capacity, corrections and read permissions checked.",
);
const args = process.argv.slice(2);
if (args.length) {
  assert.deepEqual(args, ["--collect"]);
  try {
    await batch.collect();
  } catch (e) {
    console.error(e instanceof Error ? e.message.slice(0, 160) : "Collection stopped");
    process.exitCode = 1;
  }
}
