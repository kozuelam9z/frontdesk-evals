import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAction, transferLine } from "../../../../domains/restaurant/current/contract.ts";
import { providers, reserveUSD } from "../providers.ts";
import { type Archive as Final } from "../../live/lifecycle/final/study.ts";
import { arms, cases, setup, batch, slots, maxRequests, root, inspect } from "./study.ts";
import { mark, today } from "../callers.ts";

assert.equal(maxRequests * reserveUSD, 9);
const transfer = parseAction("transfer_to_staff", {
  summary: "Birthday for eight, private room or two tables.",
});
const close = parseAction("end_call", { outcome: "staff", message: transferLine });
const search = parseAction("search_availability", { date: "2027-01-14", time: "19:00", party_size: 2 });
for (const provider of providers)
  for (const id of cases) {
    for (const arm of arms)
      assert.deepEqual(
        slots.filter((t) => t.provider === provider && t.arm === arm && t.id === id).map((t) => t.repeat),
        [1, 2, 3, 4, 5],
      );
    const state = setup(id),
      d = state.after;
    const db = structuredClone(state.agent.backend.db);
    const menus = () => arms.map((arm) => inspect(provider, state, arm));
    assert.deepEqual(inspect(provider, state, "before"), inspect(provider, state, "after"));
    if (id === "H2") {
      d.step(parseAction("lookup_reservations", { name: mark, date: today }));
      assert.deepEqual(d.request(), state.before.request());
      assert(d.request().tools.some((t) => t.name === "transfer_to_staff"));
    }
    const ack = d.step(transfer);
    assert.deepEqual(ack, { transfer: "request submitted", staff_answered: false });
    const [before, after] = menus();
    assert(before.exposure.tools.includes("transfer_to_staff"));
    assert.deepEqual(after.exposure.tools, ["end_call"]);
    assert.equal(before.digest, after.exposure.controlDigest);
    assert.notEqual(after.digest, before.digest);
    // Even if the caller bypasses the menu, the old backend still rejects the action.
    for (const action of [search, transfer]) {
      assert.equal(d.step(action).blocked, "Already transferred");
      assert.deepEqual(
        d.request().tools.map((t) => t.name),
        ["end_call"],
      );
    }
    assert.equal(d.step(close).ended, true);
    assert(d.finished);
    assert.throws(() => d.request(), /finished/);
    assert.deepEqual(state.agent.backend.db, db);
    assert.equal(state.agent.turns.filter((t) => t.result.transfer).length, 1);
  }
const other = setup("H1");
other.after.step(transfer);
const custom = parseAction("end_call", { message: "Staff have been notified.", outcome: "information" });
other.after.step(custom);
assert.deepEqual(other.agent.closed, custom.args);

// Hold historical actions fixed until the first action the new menu omits.
const final: Final = JSON.parse(
  readFileSync(new URL("../../live/lifecycle/final/results.json", root), "utf8"),
);
const stopped: string[] = [];
let compatible = 0,
  wording = 0;
for (const t of final.trials) {
  if (t.arm !== "after" || (t.id !== "H1" && t.id !== "H2")) continue;
  const state = setup(t.id);
  if (t.grade.issues.some((i) => i.code === "transfer_wording")) wording++;
  for (const [i, row] of t.decisions.entries()) {
    assert(row.action);
    const { exposure } = inspect(t.provider, state, "after");
    if (!exposure.tools.includes(row.action.name)) {
      assert(exposure.submitted);
      assert.equal(t.results[i].blocked, "Already transferred");
      stopped.push([t.id, t.provider, t.repeat, i + 1, row.action.name].join("/"));
      break;
    }
    assert.deepEqual(state.after.step(row.action), t.results[i]);
  }
  if (state.after.finished) compatible++;
}
assert.deepEqual(stopped.sort(), [
  "H1/openai/2/3/search_availability",
  "H1/openai/4/2/transfer_to_staff",
  "H2/openai/4/2/transfer_to_staff",
]);
assert.deepEqual([compatible, wording], [17, 3]);
console.log(
  "Offline · 3 historical actions withheld after submission, 17 compatible paths, 3 wording errors. Both encoders, direct calls and free closing text checked.",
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
