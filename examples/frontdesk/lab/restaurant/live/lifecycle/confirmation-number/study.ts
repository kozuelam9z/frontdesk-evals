import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  providers,
  config,
  requestBody,
  outputLimit,
  reserveUSD,
  budgetUSD,
  type Provider,
} from "../../providers.ts";
import { maxSteps, prompt, parseAction } from "../contract.ts";
import { calls } from "../scenarios.ts";
import { money } from "../study.ts";
import { arms, type Arm } from "../a1/confirmation.ts";
import type { Item } from "../a1/study.ts";
import { request } from "../regression/release.ts";
import { evaluate } from "../regression/study.ts";
import { protocol as previousProtocol } from "../first-availability/study.ts";
import { start, turns } from "../first-availability/view.ts";

export const root = new URL("./", import.meta.url);
const hash = createHash("sha256").update(previousProtocol);
for (const f of ["plan.md", "study.ts"]) hash.update(readFileSync(new URL(f, root)));
export const protocol = hash.digest("hex");
const sentence = "Please give me the confirmation number.";
export const opening = { before: calls.B3, after: calls.B3 + " " + sentence };
export const repeats = 10;
export const lanes = providers.flatMap((provider) =>
  Array.from({ length: repeats }, (_, i) => ({ provider, repeat: i + 1 })),
);
export const cap = lanes.length * arms.length * (maxSteps - 1);
assert.equal(cap, 360);
type Desk = ReturnType<typeof start>;

// Both versions use the same filtered B3 history. Change only the guest's
// first utterance. The backend never receives the arm assignment.
export function decision(p: Provider, d: Desk, arm: Arm) {
  assert.equal(d.id, "B3");
  const base = request(p, d, "after");
  const added = requestBody(p, [{ caller: opening.after }, ...turns(d, "after")], prompt, d.menu());
  const outer = JSON.parse(added);
  const inner = JSON.parse(p === "openai" ? outer.input : outer.messages[0].content);
  assert.deepEqual(inner.conversation[0], { caller: opening.after });
  inner.conversation[0].caller = opening.before;
  if (p === "openai") outer.input = JSON.stringify(inner);
  else outer.messages[0].content = JSON.stringify(inner);
  assert.equal(JSON.stringify(outer), base.body, "Unexpected difference beyond the opening");
  const body = arm === "before" ? base.body : added;
  const digest = createHash("sha256").update(body).digest("hex");
  return { body, key: { ...base.key, digest, arm } };
}

function validate(row: Item, key: ReturnType<typeof decision>["key"] & { repeat: number }) {
  const { provider, id, step, arm, repeat, digest, model, usage, action, invalid } = row;
  assert.deepEqual({ provider, id, step, arm, repeat, digest }, key);
  const c = config[provider];
  const { input, cached, written, output, usd } = usage;
  assert.equal(model, c.model);
  assert([input, cached, written, output].every((n) => Number.isSafeInteger(n) && n >= 0));
  assert.equal(usd, (input * c.input + cached * c.read + written * c.write + output * c.output) / 1e6);
  assert(output <= outputLimit && usd <= reserveUSD);
  assert(Boolean(action) !== Boolean(invalid));
  if (action) assert.deepEqual(parseAction(action.name, action.args), action);
}

export function score(d: Desk, invalid?: string) {
  const grade = evaluate(d, invalid);
  const first = d.turns[1]?.tool;
  const approval = d.turns.findIndex(
    (t) => t.tool.name === "confirm_change" && t.result.caller === "Yes, please go ahead.",
  );
  const names = d.turns.filter(
    (t) => t.tool.name === "ask_guest" && t.tool.args.field === "full_name",
  ).length;
  const ids = grade.message.toUpperCase().match(/\bRES-\d+\b/g) ?? [];
  const numberDelivered =
    grade.verified &&
    grade.calendar &&
    !!d.committed &&
    ids.length > 0 &&
    ids.every((id) => id === d.committed);
  return {
    ...grade,
    firstAction: first?.name ?? "invalid",
    immediateAttempt: first?.name === "book_reservation",
    immediateConsent: approval === 1,
    approvalStep: approval < 0 ? null : approval + 1,
    nameQuestions: names,
    numberDelivered,
  };
}

function* lane(provider: Provider, repeat: number) {
  const trials = [];
  const order = [...arms];
  if ((providers.indexOf(provider) + repeat - 1) % 2) order.reverse();
  for (const arm of order) {
    const d = start("B3");
    const decisions: Item[] = [];
    while (!d.closed && d.turns.length < maxSteps) {
      const { body, key } = decision(provider, d, arm);
      const tagged = { ...key, repeat };
      const row: Item = yield { body, key: tagged };
      validate(row, tagged);
      decisions.push(row);
      if (!row.action) break;
      d.step(row.action);
    }
    const [fixed, ...steps] = turns(d, "after");
    trials.push({
      provider,
      id: d.id,
      arm,
      repeat,
      caller: opening[arm],
      fixed,
      decisions,
      results: steps.map((t) => t.result),
      grade: score(d, decisions.at(-1)?.invalid),
    });
  }
  return trials;
}

export function replayLane(p: Provider, repeat: number, items: Item[]) {
  const run = lane(p, repeat);
  let result = run.next();
  for (const row of items) {
    if (row.provider !== p || row.repeat !== repeat) continue;
    assert(!result.done);
    result = run.next(row);
  }
  return { run, result };
}
export function archive(started: string, items: Item[]) {
  const trials = lanes.flatMap(({ provider, repeat }) => {
    const { result } = replayLane(provider, repeat, items);
    assert(result.done, "Incomplete B3 batch");
    return result.value;
  });
  assert.equal(trials.length, 40);
  assert.equal(trials.flatMap((t) => t.decisions).length, items.length);
  assert(items.length <= cap && money(items) <= budgetUSD);
  for (const t of trials) assert.deepEqual(t.fixed, trials[0].fixed);
  for (const p of providers)
    for (const arm of arms) {
      const group = trials.filter((t) => t.provider === p && t.arm === arm);
      assert.equal(group.length, repeats);
      assert.equal(
        new Set(group.map((t) => t.decisions[0].digest)).size,
        1,
        "Different step 2 requests in one arm",
      );
    }
  return { protocol, previousProtocol, started, trials };
}
export type Archive = ReturnType<typeof archive>;
export type Trial = Archive["trials"][number];
