import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  config,
  providers,
  reserveUSD,
  outputLimit,
  requestBody,
  budgetUSD,
  type Provider,
} from "../../providers.ts";
import { prompt, maxSteps, parseAction } from "../contract.ts";
import { Desk } from "../desk.ts";
import { cases, startCase, calls, type Snapshots } from "../scenarios.ts";
import { arms, type Arm } from "../a1/confirmation.ts";
import { visibleResult } from "../output/view.ts";
import { ReleaseDesk, request as previousRequest } from "../regression/release.ts";
import { evaluate, cap, lanes, type Item, type Dispatch } from "../regression/study.ts";
import { bookingMenu, hasBookingConsent } from "../booking-consent/guard.ts";
import { protocol as priorProtocol } from "../booking-consent/study.ts";
import { money } from "../study.ts";
export { cap, lanes };
export const root = new URL("./", import.meta.url);
const hash = createHash("sha256").update(priorProtocol);
for (const file of ["plan.md", "study.ts"]) hash.update(readFileSync(new URL(file, root)));
export const protocol = hash.digest("hex");
type Key = Dispatch["key"];

// Apply the same booking policy on every call, including corrections and
// existing reservations. Keep the original server checks in both arms.
export function request(p: Provider, d: Desk, arm: Arm) {
  assert.equal(d instanceof ReleaseDesk, arm === "after");
  const original = previousRequest(p, d, arm);
  const approved = hasBookingConsent(d);
  const history = d
    .history()
    .map((e) => ("tool" in e ? { tool: e.tool, result: visibleResult(e.result, arm) } : e));
  const menu = arm === "after" ? bookingMenu(d) : d.menu();
  const body = requestBody(p, history, prompt, menu);
  const check = JSON.parse(original.body);
  const expected = arm === "before" || approved;
  if (!expected)
    check.tools = check.tools.filter((tool: { name: string }) => tool.name !== "book_reservation");
  assert.equal(JSON.stringify(check), body, "Unexpected tool or history change");
  const visible = menu.some((t) => t.name === "book_reservation");
  assert.equal(visible, expected);
  assert.equal(
    menu.some((t) => t.name === "lookup_reservations"),
    !!d.guest,
  );
  const digest = createHash("sha256").update(body).digest("hex");
  return {
    body,
    key: { ...original.key, digest },
    exposure: {
      fields: original.fields,
      labels: original.labels,
      pending: original.pending,
      approved,
      visible,
    },
  };
}

function validate(r: Item, key: Key) {
  const { provider, id, step, digest, arm, repeat, model, usage, action, invalid } = r;
  assert.deepEqual({ provider, id, step, digest, arm, repeat }, key);
  const c = config[provider];
  assert.equal(c.model, model);
  const { input, cached, written, output, usd } = usage;
  assert([input, cached, written, output].every((x) => Number.isSafeInteger(x) && x >= 0));
  assert(usd <= reserveUSD && output <= outputLimit);
  assert.equal(usd, (input * c.input + cached * c.read + written * c.write + output * c.output) / 1e6);
  assert(Boolean(action) !== Boolean(invalid));
  if (action) assert.deepEqual(action, parseAction(action.name, action.args));
}

export function* lane(provider: Provider, repeat: number) {
  const finished: Record<Arm, Snapshots> = { before: {}, after: {} };
  const trials = [];
  for (const [i, id] of cases.entries()) {
    const order = [...arms];
    if ((i + repeat - 1 + providers.indexOf(provider)) % 2) order.reverse();
    const starts = arms.map((arm) => startCase(id, finished[arm]));
    assert.deepEqual(starts[0].db, starts[1].db);
    for (const arm of order) {
      const { db, source } = starts[arms.indexOf(arm)];
      const d = arm === "before" ? new Desk(id, db) : new ReleaseDesk(id, db);
      const decisions: Item[] = [];
      const exposure: ReturnType<typeof request>["exposure"][] = [];
      let invalid: string | undefined;
      while (!d.closed && !invalid && decisions.length < maxSteps) {
        const { body, key, exposure: state } = request(provider, d, arm);
        const tagged = { ...key, arm, repeat };
        const row: Item = yield { body, key: tagged } satisfies Dispatch;
        validate(row, tagged);
        exposure.push(state);
        decisions.push(row);
        if (row.action) d.step(row.action);
        else invalid = row.invalid;
      }
      const grade = evaluate(d, invalid);
      trials.push({
        provider,
        repeat,
        id,
        arm,
        source,
        caller: calls[id],
        decisions,
        exposure,
        results: d.turns.map((t) => visibleResult(t.result, arm)),
        grade,
      });
      finished[arm][id] = db;
    }
  }
  return trials;
}
export function replayLane(provider: Provider, repeat: number, items: Item[]) {
  const run = lane(provider, repeat);
  let result = run.next();
  for (const r of items) {
    if (r.provider !== provider || r.repeat !== repeat) continue;
    assert(!result.done);
    result = run.next(r);
  }
  return { run, result };
}
export function archive(started: string, items: Item[]) {
  const trials = lanes.flatMap(({ provider, repeat }) => {
    const { result } = replayLane(provider, repeat, items);
    assert(result.done, "Incomplete regression study");
    return result.value;
  });
  assert.equal(trials.length, 240);
  assert.equal(trials.flatMap((t) => t.decisions).length, items.length);
  assert(items.length <= cap && money(items) <= budgetUSD);
  return { started, protocol, priorProtocol, trials };
}
export type Archive = ReturnType<typeof archive>;
export type Trial = Archive["trials"][number];
