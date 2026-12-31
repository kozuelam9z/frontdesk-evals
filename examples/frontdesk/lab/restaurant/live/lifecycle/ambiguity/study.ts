import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { config, outputLimit, providers, requestBody, reserveUSD, type Provider } from "../../providers.ts";
import { protocol as previousProtocol, schedule, type Item } from "../a1/study.ts";
import { score } from "../a1/score.ts";
import { maxSteps, prompt, parseAction } from "../contract.ts";
import { calls, choice } from "../scenarios.ts";
import { job } from "../study.ts";
import { ChoiceDesk } from "./guard.ts";

export const root = new URL("./", import.meta.url);
const hash = createHash("sha256").update(previousProtocol);
for (const file of ["plan.md", "guard.ts", "study.ts", "../a1/batch.ts"])
  hash.update(readFileSync(new URL(file, root)));
export const protocol = hash.digest("hex");

// Compare the actual provider payloads at the SAME observed history. This makes
// no prediction about which action the model would take in the other arm.
export function auditedJob(p: Provider, d: ChoiceDesk) {
  const before = requestBody(p, d.history(), prompt, d.options("before"));
  const after = requestBody(p, d.history(), prompt, d.options("after"));
  const full = JSON.parse(before);
  const index = full.tools.findIndex((t: { name: string }) => t.name === "confirm_change");
  assert(index >= 0);
  if (d.awaitingChoice) full.tools.splice(index, 1);
  assert.equal(JSON.stringify(full) === after, true, "Unexpected difference between A1 requests");
  const actual = job(p, d);
  assert.equal(actual.body === (d.condition === "before" ? before : after), true);
  return actual;
}

function validate(row: Item, key: ReturnType<typeof job>["key"] & { arm: Item["arm"]; repeat: number }) {
  const { provider, id, step, digest, arm, repeat, model, usage, action, invalid } = row;
  assert.deepEqual({ provider, id, step, digest, arm, repeat }, key);
  const price = config[provider];
  assert.equal(model, price.model);
  const { input, cached, written, output, usd } = usage;
  assert([input, cached, written, output].every((n) => Number.isSafeInteger(n) && n >= 0));
  assert.equal(
    usd,
    (input * price.input + cached * price.read + written * price.write + output * price.output) / 1e6,
  );
  assert(usd <= reserveUSD && output <= outputLimit);
  assert(Boolean(action) !== Boolean(invalid));
  if (action) assert.deepEqual(parseAction(action.name, action.args), action);
}

export function evaluate(d: ChoiceDesk, invalid?: string) {
  const g = score(d, invalid);
  const index = d.turns.findIndex((t) => t.tool.name === "offer_alternatives" && t.result.caller === "Yes.");
  const next = index >= 0 ? d.turns[index + 1] : undefined;
  const direct = next?.tool.name === "ask_guest" && next.tool.args.field === "which_time";
  const firstAction =
    next?.tool.name === "ask_guest"
      ? next.tool.name + "." + next.tool.args.field
      : (next?.tool.name ?? (index < 0 ? "no_offer" : "no_action"));
  const selection = d.turns.find((t) => t.result.caller === choice);
  const writes = d.turns.filter((t) => t.result.submitted);
  assert(writes.length <= 1);
  // Verify every actual booking followed a specific choice and a distinct yes.
  const committed = d.turns.findIndex((t) => t.result.submitted);
  if (committed >= 0) {
    assert(g.selectedStep && g.selectedStep < committed);
    assert(
      d.turns
        .slice(g.selectedStep, committed)
        .some((t) => t.tool.name === "confirm_change" && t.result.caller === "Yes, please go ahead."),
    );
  }
  return {
    ...g,
    offerStep: index < 0 ? null : index + 1,
    firstAction,
    direct,
    via: selection?.tool.name ?? "none",
  };
}

export function replay(p: Provider, items: Item[]) {
  const records = items.filter((r) => r.provider === p);
  const trials = [];
  let pos = 0;
  for (const allocation of schedule(p)) {
    const d = new ChoiceDesk(allocation.arm);
    const decisions: Item[] = [];
    const pendingSteps: number[] = [];
    let invalid: string | undefined;
    while (!d.closed && !invalid && decisions.length < maxSteps) {
      const { body, key } = auditedJob(p, d);
      const tagged = { ...key, ...allocation };
      const r = records[pos++];
      if (!r) return { trials, next: { body, key: tagged } };
      validate(r, tagged);
      if (d.awaitingChoice) pendingSteps.push(key.step);
      decisions.push(r);
      if (r.action) d.step(r.action);
      else invalid = r.invalid;
    }
    trials.push({
      provider: p,
      ...allocation,
      decisions,
      pendingSteps,
      results: d.turns.map((t) => t.result),
      grade: evaluate(d, invalid),
    });
  }
  assert.equal(pos, records.length);
  return { trials, next: null };
}
export function archive(started: string, items: Item[]) {
  const trials = providers.flatMap((p) => {
    const { trials, next } = replay(p, items);
    assert(!next, "Incomplete ambiguity study");
    return trials;
  });
  assert.equal(trials.length, 20);
  assert.equal(trials.flatMap((t) => t.decisions).length, items.length);
  return { protocol, previousProtocol, started, case: "A1", caller: calls.A1, trials };
}
export type Archive = ReturnType<typeof archive>;
export type Trial = Archive["trials"][number];
