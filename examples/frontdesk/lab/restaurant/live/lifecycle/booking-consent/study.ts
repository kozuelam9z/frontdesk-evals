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
import { money } from "../study.ts";
import { arms, type Arm } from "../a1/confirmation.ts";
import type { Item } from "../a1/study.ts";
import { start, turns } from "../first-availability/view.ts";
import {
  decision as previousDecision,
  protocol as previousProtocol,
  opening,
  score,
  lanes,
  cap,
  repeats,
} from "../confirmation-number/study.ts";
import { bookingMenu, hasBookingConsent } from "./guard.ts";
export { lanes, cap };
export const root = new URL("./", import.meta.url);
const hash = createHash("sha256").update(previousProtocol);
for (const file of ["plan.md", "guard.ts", "study.ts"]) hash.update(readFileSync(new URL(file, root)));
export const protocol = hash.digest("hex");

export function decision(p: Provider, d: ReturnType<typeof start>, arm: Arm) {
  const baseline = previousDecision(p, d, "after");
  const gated = requestBody(p, [{ caller: opening.after }, ...turns(d, "after")], prompt, bookingMenu(d));
  const approved = hasBookingConsent(d);
  const expected = JSON.parse(baseline.body);
  const bookingIndex = expected.tools.findIndex((tool: { name: string }) => tool.name === "book_reservation");
  assert(bookingIndex >= 0);
  if (!approved) expected.tools.splice(bookingIndex, 1);
  assert.equal(JSON.stringify(expected), gated, "Unexpected difference beyond booking access");
  const body = arm === "before" ? baseline.body : gated;
  const tools = JSON.parse(body).tools as { name: string }[];
  const visible = tools.some((t) => t.name === "book_reservation");
  assert.equal(visible, arm === "before" || approved);
  const digest = createHash("sha256").update(body).digest("hex");
  const access = { approved, visible, toolCount: tools.length };
  return { body, key: { ...baseline.key, digest, arm }, access };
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

function* lane(provider: Provider, repeat: number) {
  const trials = [];
  const order = [...arms];
  if ((providers.indexOf(provider) + repeat - 1) % 2) order.reverse();
  for (const arm of order) {
    const d = start("B3");
    const decisions: Item[] = [];
    const access: ReturnType<typeof decision>["access"][] = [];
    while (!d.closed && d.turns.length < maxSteps) {
      const { body, key, access: menu } = decision(provider, d, arm);
      const tagged = { ...key, repeat };
      const row: Item = yield { body, key: tagged };
      validate(row, tagged);
      access.push(menu);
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
      caller: opening.after,
      access,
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
