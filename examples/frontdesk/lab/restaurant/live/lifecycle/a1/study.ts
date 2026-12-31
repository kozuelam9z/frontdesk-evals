import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { config, providers, reserveUSD, budgetUSD, outputLimit, type Provider } from "../../providers.ts";
import { maxSteps, parseAction, type Action } from "../contract.ts";
import { calls, choice } from "../scenarios.ts";
import { job, protocol as pilotProtocol, type RecordItem, type Raw } from "../study.ts";
import { A1Desk, arms, type Arm } from "./confirmation.ts";
import { score } from "./score.ts";

export const root = new URL("./", import.meta.url);
const hash = createHash("sha256").update(pilotProtocol);
for (const file of ["plan.md", "confirmation.ts", "score.ts", "study.ts", "../study.ts"])
  hash.update(readFileSync(new URL(file, root)));
export const protocol = hash.digest("hex");
export const repeats = 5;
export const cap = arms.length * providers.length * repeats * maxSteps;
assert.equal(cap, 200);
assert(cap * reserveUSD <= budgetUSD);
type Allocation = { arm: Arm; repeat: number };
export type Item = RecordItem & Allocation;
export type Original = Raw & Allocation;
export function schedule(p: Provider) {
  return Array.from({ length: repeats }, (_, i) => {
    const pair = [...arms];
    if ((i + providers.indexOf(p)) % 2) pair.reverse();
    return pair.map((arm) => ({ arm, repeat: i + 1 }));
  }).flat();
}

function verify(item: Item, key: ReturnType<typeof job>["key"] & Allocation) {
  const { provider, id, step, digest, arm, repeat, model, usage, action, invalid } = item;
  assert.deepEqual({ provider, id, step, digest, arm, repeat }, key);
  const c = config[provider];
  assert.equal(model, c.model);
  const { input, cached, written, output, usd } = usage;
  assert([input, cached, written, output].every((n) => Number.isSafeInteger(n) && n >= 0));
  assert.equal(usd, (input * c.input + cached * c.read + written * c.write + output * c.output) / 1e6);
  assert(usd <= reserveUSD && output <= outputLimit);
  assert(Boolean(action) !== Boolean(invalid));
  if (action) assert.deepEqual(parseAction(action.name, action.args), action);
}

// Stop the alternate replay immediately when the tool returns a different result.
// Reusing subsequent model decisions under changed history would be invalid.
export function compareStep(p: Provider, desk: A1Desk, twin: A1Desk | undefined, a: Action) {
  if (twin) assert.equal(job(p, desk).body, job(p, twin).body);
  const result = desk.step(a);
  if (!twin) return false;
  const other = twin.step(a);
  if (isDeepStrictEqual(result, other)) {
    assert.deepEqual(desk.backend.db, twin.backend.db);
    return false;
  }
  assert.equal(a.name, "confirm_change");
  assert.equal(desk.turns.at(-2)?.result.caller, choice);
  const [before, after] = desk.arm === "before" ? [result, other] : [other, result];
  assert.equal(before.blocked, "Check this exact available sitting first");
  assert.equal(after.caller, "Yes, please go ahead.");
  assert.deepEqual(after.readback, a.args);
  assert.deepEqual(desk.backend.db, twin.backend.db);
  return true;
}

export function replay(p: Provider, records: Item[]) {
  const ordered = records.filter((r) => r.provider === p);
  const trials = [];
  let pos = 0;
  for (const allocation of schedule(p)) {
    const { arm, repeat } = allocation;
    const d = new A1Desk(arm);
    const twin = new A1Desk(arm === "before" ? "after" : "before");
    let divergence: number | null = null;
    const decisions: Item[] = [];
    let invalid: string | undefined;
    while (!invalid && !d.closed && decisions.length < maxSteps) {
      const { body, key } = job(p, d);
      const tagged = { ...key, ...allocation };
      const row = ordered[pos++];
      if (!row) return { trials, next: { body, key: tagged } };
      verify(row, tagged);
      decisions.push(row);
      if (!row.action) invalid = row.invalid;
      else if (compareStep(p, d, divergence ? undefined : twin, row.action)) divergence = row.step;
    }
    const grade = score(d, invalid);
    trials.push({
      provider: p,
      arm,
      repeat,
      decisions,
      results: d.turns.map((t) => t.result),
      divergence,
      grade,
    });
  }
  assert.equal(pos, ordered.length);
  return { trials, next: null };
}

export function archive(started: string, items: Item[]) {
  const trials = providers.flatMap((p) => {
    const { trials, next } = replay(p, items);
    assert(!next, "Incomplete A1 experiment");
    return trials;
  });
  assert.equal(trials.length, 20);
  assert.equal(items.length, trials.flatMap((t) => t.decisions).length);
  return { protocol, pilotProtocol, started, case: "A1", caller: calls.A1, trials };
}
export type Archive = ReturnType<typeof archive>;
export type Trial = Archive["trials"][number];
