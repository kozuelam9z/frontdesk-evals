import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { completenessDesk } from "../../../../domains/restaurant/current/completeness.ts";
import { executionDesk } from "../../../../domains/restaurant/current/execution.ts";
import { handoffDesk } from "../../../../domains/restaurant/current/handoff.ts";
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
  ...["handoff", "completeness", "availability", "execution", "agent", "guardrails", "contract"].map(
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
  cases = ["H1", "H2"] as const;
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
  // Neither opening requests a modification or cancellation.
  const before = completenessDesk(agent, executionDesk(agent));
  const after = handoffDesk(agent, before);
  return { agent, before, after };
}

export function inspect(
  p: Provider,
  { agent: a, before, after }: ReturnType<typeof setup>,
  arm: Slot["arm"],
) {
  const control = before.request(),
    candidate = after.request();
  const submitted = a.turns.some(
    (r) => r.tool.name === "transfer_to_staff" && r.result.transfer === "request submitted",
  );
  assert.equal(a.transferred, submitted);
  const encode = (x: typeof control) => requestBody(p, x.history, x.prompt, x.tools);
  const original = encode(control),
    revised = encode(candidate);
  const expected = JSON.parse(original);
  if (submitted) {
    assert(expected.tools.length > 1);
    expected.tools = expected.tools.filter((t: { name: string }) => t.name === "end_call");
    assert.equal(expected.tools.length, 1);
  }
  assert.equal(
    revised,
    submitted ? JSON.stringify(expected) : original,
    "Unexpected crossover between policies",
  );
  const body = arm === "after" ? revised : original;
  const tools = (arm === "after" ? candidate : control).tools.map((x) => x.name);
  const hashBody = (data: string) => createHash("sha256").update(data).digest("hex");
  return { body, digest: hashBody(body), exposure: { submitted, tools, controlDigest: hashBody(original) } };
}

export function* call(s: Slot) {
  const state = setup(s.id);
  const { agent: a, before, after } = state;
  const observer = new Desk(s.id, structuredClone(a.backend.db));
  const desk = s.arm === "after" ? after : before;
  let invalid: string | undefined;
  const steps = [];
  while (!desk.finished && !invalid) {
    const { body, digest, exposure } = inspect(s.provider, state, s.arm);
    const row: Decision = yield { body, digest, step: steps.length + 1 };
    validate(s.provider, row, digest);
    if (!row.action) invalid = row.invalid;
    else if (!exposure.tools.includes(row.action.name)) invalid = "Unoffered action";
    const result = invalid ? undefined : desk.step(row.action!);
    steps.push({ ...row, exposure, ...(result ? { result } : {}) });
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
  file: "reports/restaurant-human-handoff.json",
  cap: maxRequests,
});
