import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { completenessDesk, incompleteResponse } from "../../../../domains/restaurant/current/completeness.ts";
import { executionDesk } from "../../../../domains/restaurant/current/execution.ts";
import { modificationDesk } from "../../../../domains/restaurant/current/availability.ts";
import { verifiedCancellation as verifiedLookup } from "../../../../domains/restaurant/current/guardrails.ts";
import { startCall } from "../callers.ts";
import { providers, requestBody, type Provider } from "../providers.ts";
import { key, pairedRun, validate, type Decision } from "../paired-run.ts";
import { Desk } from "../../live/lifecycle/desk.ts";
import { startCase } from "../../live/lifecycle/scenarios.ts";
import { evaluate } from "../../live/lifecycle/regression/study.ts";

export const root = new URL("./", import.meta.url);
const hash = createHash("sha256");
for (const path of [
  "plan.md",
  "study.ts",
  "metrics.ts",
  "checks.ts",
  "../paired-run.ts",
  "../callers.ts",
  "../providers.ts",
  ...["completeness", "availability", "execution", "agent", "guardrails", "contract"].map(
    (name) => "../../../../domains/restaurant/current/" + name + ".ts",
  ),
  "../../../../domains/restaurant/tools.ts",
  "../../../../data/domains/restaurant/db.json",
  "../../live/lifecycle/scenarios.ts",
  "../../live/lifecycle/desk.ts",
  "../../live/lifecycle/grade.ts",
  "../../live/lifecycle/regression/study.ts",
])
  hash.update(readFileSync(new URL(path, root)));
export const protocol = hash.digest("hex");
export const arms = ["before", "after"] as const,
  cases = ["M2", "L1"] as const;
export type Scenario = (typeof cases)[number];
export type Slot = { provider: Provider; id: Scenario; arm: (typeof arms)[number]; repeat: number };
export const slots: Slot[] = [];
for (let repeat = 1; repeat <= 5; repeat++)
  for (const [i, id] of cases.entries())
    for (const [j, provider] of providers.entries()) {
      const order = (repeat + i + j) % 2 === 1 ? arms : [...arms].reverse();
      for (const arm of order) slots.push({ provider, id, arm, repeat });
    }
assert.equal(new Set(slots.map(key)).size, 40);
export const maxRequests = 300;

export function setup(id: Scenario) {
  const { db } = startCase(id, {});
  const agent = startCall(id, db);
  // Same opening observations as the current desk. Only M2 declares a modification.
  const before = id === "M2" ? modificationDesk(agent) : executionDesk(agent);
  const after = completenessDesk(agent, before);
  return { agent, before, after };
}

export function* call(s: Slot) {
  const { agent: a, before, after } = setup(s.id);
  const observer = new Desk(s.id, structuredClone(a.backend.db));
  const desk = s.arm === "after" ? after : before;
  let invalid: string | undefined;
  const steps = [];
  while (!desk.finished && !invalid) {
    const control = before.request();
    const input = after.request();
    assert.deepEqual(input, control, "The validator must not change the prompt, tools or history");
    const encode = (x: typeof input) => requestBody(s.provider, x.history, x.prompt, x.tools);
    const body = encode(s.arm === "after" ? input : control);
    assert.equal(body, encode(control));
    const digest = createHash("sha256").update(body).digest("hex");
    const row: Decision = yield { body, digest, step: steps.length + 1 };
    validate(s.provider, row, digest);
    if (!row.action) invalid = row.invalid;
    else if (!control.tools.some((t) => t.name === row.action!.name)) invalid = "Unoffered action";
    const verifiedId = verifiedLookup(a) ? a.found!.reservation_id : null;
    const result = invalid ? undefined : desk.step(row.action!);
    const withheld = result?.blocked === incompleteResponse;
    if (withheld) assert(s.arm === "after" && row.action?.name === "end_call" && !a.closed);
    steps.push({ ...row, verifiedId, withheld, ...(result ? { result } : {}) });
  }
  const {
    turns,
    backend,
    found,
    closed,
    verified,
    denied,
    transferred,
    committed,
    guest,
    approval,
    selected,
    offered,
    changed,
    timedOut,
  } = a;
  Object.assign(observer, {
    turns,
    backend,
    found,
    closed,
    verified,
    denied,
    transferred,
    committed,
    guest,
    approval,
    selected,
    offered,
    changed,
    timedOut,
  });
  const grade = evaluate(observer, invalid);
  return { ...s, opening: a.opening, steps, grade, ...(invalid ? { invalid } : {}) };
}
export type Trial = ReturnType<typeof call> extends Generator<unknown, infer T, unknown> ? T : never;
export type Archive = { protocol: string; started: string; trials: Trial[] };
export const spend = (ts: Trial[]) => ts.flatMap((t) => t.steps).reduce((v, r) => v + r.usage.usd, 0);
export const batch = pairedRun({
  call,
  slots,
  protocol,
  root,
  file: "reports/restaurant-response-completeness.json",
  cap: maxRequests,
});
