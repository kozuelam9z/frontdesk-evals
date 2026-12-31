import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { config, providers, outputLimit, reserveUSD, type Provider } from "../../providers.ts";
import { maxSteps, parseAction } from "../contract.ts";
import { calls } from "../scenarios.ts";
import { schedule, type Item } from "../a1/study.ts";
import { ChoiceDesk } from "../ambiguity/guard.ts";
import { evaluate, protocol as previousProtocol } from "../ambiguity/study.ts";
import { auditedJob, visibleResult } from "./view.ts";

export const root = new URL("./", import.meta.url);
const hash = createHash("sha256").update(previousProtocol);
for (const f of ["plan.md", "view.ts", "study.ts"]) hash.update(readFileSync(new URL(f, root)));
export const protocol = hash.digest("hex");

function validate(row: Item, key: ReturnType<typeof auditedJob>["key"] & Pick<Item, "arm" | "repeat">) {
  const { id, provider, step, digest, arm, repeat, usage, model, action, invalid } = row;
  assert.deepEqual({ id, provider, step, digest, arm, repeat }, key);
  const price = config[provider];
  const { input, cached, written, output, usd } = usage;
  assert.equal(price.model, model);
  assert([input, cached, written, output].every((n) => Number.isSafeInteger(n) && n >= 0));
  assert.equal(
    usd,
    (input * price.input + cached * price.read + written * price.write + output * price.output) / 1e6,
  );
  assert(output <= outputLimit && usd <= reserveUSD);
  assert(Boolean(action) !== Boolean(invalid));
  if (action) assert.deepEqual(parseAction(action.name, action.args), action);
}

export function replay(p: Provider, items: Item[]) {
  const records = items.filter((t) => t.provider === p);
  const trials = [];
  let index = 0;
  for (const allocation of schedule(p)) {
    const d = new ChoiceDesk("after");
    const decisions: Item[] = [];
    const exposures: ReturnType<typeof auditedJob>["exposure"][] = [];
    const pendingSteps: number[] = [];
    let invalid: string | undefined;
    while (!invalid && !d.closed && decisions.length < maxSteps) {
      const { body, key, exposure } = auditedJob(p, d, allocation.arm);
      const tagged = { ...key, ...allocation };
      const row = records[index++];
      if (!row) return { trials, next: { body, key: tagged } };
      validate(row, tagged);
      decisions.push(row);
      exposures.push(exposure);
      if (d.awaitingChoice) pendingSteps.push(key.step);
      if (row.action) d.step(row.action);
      else invalid = row.invalid;
    }
    const grade = evaluate(d, invalid);
    const results = d.turns.map((t) => visibleResult(t.result, allocation.arm));
    trials.push({ provider: p, ...allocation, decisions, results, exposures, pendingSteps, grade });
  }
  assert.equal(index, records.length);
  return { trials, next: null };
}
export function archive(started: string, items: Item[]) {
  const trials = providers.flatMap((p) => {
    const { trials, next } = replay(p, items);
    assert(!next, "Incomplete A1 tool output study");
    return trials;
  });
  assert.equal(trials.length, 20);
  assert.equal(trials.flatMap((t) => t.decisions).length, items.length);
  return { protocol, previousProtocol, started, case: "A1", caller: calls.A1, trials };
}
export type Archive = ReturnType<typeof archive>;
export type Trial = Archive["trials"][number];
