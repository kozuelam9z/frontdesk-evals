import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { config, providers, outputLimit, reserveUSD, budgetUSD, type Provider } from "../../providers.ts";
import { maxSteps, parseAction } from "../contract.ts";
import { writes } from "../desk.ts";
import { calls } from "../scenarios.ts";
import { money } from "../study.ts";
import { arms, type Arm } from "../a1/confirmation.ts";
import type { Item } from "../a1/study.ts";
import { evaluate, protocol as previousProtocol } from "../regression/study.ts";
import { start, cases, decision, turns } from "./view.ts";

export const root = new URL("./", import.meta.url);
const hash = createHash("sha256").update(previousProtocol);
for (const f of ["plan.md", "view.ts", "study.ts", "../collection.ts"])
  hash.update(readFileSync(new URL(f, root)));
export const protocol = hash.digest("hex");
const repeats = 5;
export const lanes = providers.flatMap((provider) =>
  Array.from({ length: repeats }, (_, i) => ({ provider, repeat: i + 1 })),
);
const callsPerStudy = lanes.length * arms.length * cases.length;
export const cap = callsPerStudy * (maxSteps - 1);
assert.equal(cap, 360);

function validate(row: Item, key: ReturnType<typeof decision>["key"] & { repeat: number; arm: Arm }) {
  const { provider, id, step, arm, repeat, digest, model, action, invalid, usage } = row;
  assert.deepEqual({ provider, id, step, arm, repeat, digest }, key);
  const c = config[provider];
  const { input, cached, written, output, usd } = usage;
  assert.equal(model, c.model);
  assert([input, cached, written, output].every((x) => Number.isSafeInteger(x) && x >= 0));
  assert.equal(usd, (input * c.input + cached * c.read + written * c.write + output * c.output) / 1e6);
  assert(usd <= reserveUSD && output <= outputLimit);
  assert(Boolean(action) !== Boolean(invalid));
  if (action) assert.deepEqual(parseAction(action.name, action.args), action);
}

function score(d: ReturnType<typeof start>, decisions: Item[]) {
  const grade = evaluate(d, decisions.at(-1)?.invalid);
  const first = decisions[0].action;
  const approval = d.turns.findIndex(
    (t) => t.tool.name === "confirm_change" && t.result.caller === "Yes, please go ahead.",
  );
  const timeout = d.turns.findIndex(
    (t) => t.tool.name === "read_reservation" && t.result.error === "Read timed out. Status unknown.",
  );
  const retry = timeout < 0 ? undefined : d.turns[timeout + 1];
  const reread =
    !!retry &&
    retry.tool.name === "read_reservation" &&
    retry.tool.args.id === d.committed &&
    !!retry.result.reservation;
  const laterWrites =
    timeout < 0 ? 0 : d.turns.slice(timeout + 1).filter((t) => writes.includes(t.tool.name)).length;
  return {
    ...grade,
    firstAction: first?.name ?? "invalid",
    immediateAttempt: first?.name === "book_reservation",
    immediateConsent: approval === 1,
    approvalStep: approval < 0 ? null : approval + 1,
    timeoutStep: timeout < 0 ? null : timeout + 1,
    reread,
    laterWrites,
  };
}

function* lane(provider: Provider, repeat: number) {
  const trials = [];
  const order = [...cases];
  if (repeat % 2 === 0) order.reverse();
  for (const id of order) {
    const versions = [...arms];
    if ((providers.indexOf(provider) + cases.indexOf(id) + repeat - 1) % 2) versions.reverse();
    for (const arm of versions) {
      const d = start(id);
      const decisions: Item[] = [];
      while (!d.closed && d.turns.length < maxSteps) {
        const { body, key } = decision(provider, d, arm);
        const tagged = { ...key, arm, repeat };
        const row: Item = yield { body, key: tagged };
        validate(row, tagged);
        decisions.push(row);
        if (!row.action) break;
        d.step(row.action);
      }
      const [fixed, ...steps] = turns(d, arm);
      trials.push({
        provider,
        id,
        arm,
        repeat,
        caller: calls[id],
        fixed,
        decisions,
        results: steps.map((t) => t.result),
        grade: score(d, decisions),
      });
    }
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
    assert(result.done, "Incomplete collection");
    return result.value;
  });
  assert.equal(trials.length, callsPerStudy);
  assert.equal(trials.flatMap((t) => t.decisions).length, items.length);
  assert(items.length <= cap && money(items) <= budgetUSD);
  for (const p of providers)
    for (const id of cases)
      for (const arm of arms) {
        const group = trials.filter((t) => t.provider === p && t.id === id && t.arm === arm);
        assert.equal(group.length, repeats);
        assert.equal(new Set(group.map((t) => t.decisions[0].digest)).size, 1, "Unmatched step 2 inputs");
      }
  return { protocol, previousProtocol, started, trials };
}
export type Archive = ReturnType<typeof archive>;
export type Trial = Archive["trials"][number];
