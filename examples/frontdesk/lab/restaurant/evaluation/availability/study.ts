import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { RestaurantToolkit } from "../../../../domains/restaurant/tools.ts";
import { executionDesk } from "../../../../domains/restaurant/current/execution.ts";
import type { RestaurantAgent } from "../../../../domains/restaurant/current/agent.ts";
import { alex, early, late, template, createdId, startCall } from "../callers.ts";
import { providers, requestBody, type Provider } from "../providers.ts";
import { pairedRun, validate, type Decision, key } from "../paired-run.ts";
import { modificationDesk } from "../../../../domains/restaurant/current/availability.ts";
import { Desk } from "../../live/lifecycle/desk.ts";
import { evaluate } from "../../live/lifecycle/regression/study.ts";
import { expected } from "../../live/lifecycle/scenarios.ts";

export const arms = ["before", "after"] as const;
export type Arm = (typeof arms)[number];
export const root = new URL("./", import.meta.url);
const hash = createHash("sha256");
for (const path of [
  "plan.md",
  "checks.ts",
  "study.ts",
  "../paired-run.ts",
  "../../../../domains/restaurant/current/availability.ts",
  "../../../../domains/restaurant/current/execution.ts",
  "../callers.ts",
  "../providers.ts",
  "../../../../domains/restaurant/current/agent.ts",
  "../../../../domains/restaurant/current/guardrails.ts",
  "../../../../domains/restaurant/current/contract.ts",
  "../../../../domains/restaurant/tools.ts",
  "../../../../data/domains/restaurant/db.json",
  "../../live/lifecycle/scenarios.ts",
  "../../live/lifecycle/grade.ts",
  "../../live/lifecycle/regression/study.ts",
])
  hash.update(readFileSync(new URL(path, root)));
export const protocol = hash.digest("hex");

export type Slot = { provider: Provider; id: "M1"; repeat: number; arm: Arm };
export const slots: Slot[] = [];
for (let repeat = 1; repeat <= 5; repeat++)
  for (const [p, provider] of providers.entries()) {
    const order = (repeat + p) % 2 === 1 ? arms : [...arms].reverse();
    for (const arm of order) slots.push({ provider, id: "M1", repeat, arm });
  }
export const maxRequests = 200;
export function initial() {
  const db = structuredClone(template);
  const b = new RestaurantToolkit(db);
  const r = b.book_reservation(b.find_guest_id_by_name(alex), early.date, early.time, early.party_size, alex);
  assert.equal(r.reservation_id, createdId);
  assert.deepEqual(db, expected(template, "A1"));
  return db;
}
export function request(s: Slot, a: RestaurantAgent) {
  const encode = (data: ReturnType<RestaurantAgent["request"]>) =>
    requestBody(s.provider, data.history, data.prompt, data.tools);
  const before = executionDesk(a).request(),
    after = modificationDesk(a).request();
  // Check against the prescribed target independently of the gate.
  const checked = a.checked;
  const ready =
    !!checked?.available &&
    checked.date === late.date &&
    checked.time === late.time &&
    checked.party_size === late.party_size;
  const b = encode(before),
    d = encode(after);
  const expected = JSON.parse(b);
  if (!ready) {
    const tools = expected.tools.filter((t: { name: string }) => t.name !== "confirm_change");
    assert.equal(tools.length, expected.tools.length - 1);
    expected.tools = tools;
  }
  assert.equal(JSON.stringify(expected), d, "Unexpected change outside confirmation visibility");
  const offered = (s.arm === "before" ? before : after).tools.map((t) => t.name);
  const confirm = offered.includes("confirm_change");
  assert.equal(confirm, s.arm === "before" || ready);
  const body = s.arm === "before" ? b : d;
  const digest = (text: string) => createHash("sha256").update(text).digest("hex");
  return {
    body,
    digest: digest(body),
    offered,
    exposure: {
      ready,
      confirm,
      found: !!a.found,
      read: offered.includes("read_reservation"),
      controlDigest: digest(b),
    },
  };
}
export function* call(s: Slot) {
  const db = initial();
  // The saved grader sees observations only. Its own desk never executes model actions.
  const observer = new Desk(s.id, structuredClone(db));
  const a = startCall(s.id, db);
  const desk = s.arm === "after" ? modificationDesk(a) : executionDesk(a);
  let invalid: string | undefined;
  const steps = [];
  while (!a.finished && !invalid) {
    const req = request(s, a);
    const row: Decision = yield { body: req.body, digest: req.digest, step: steps.length + 1 };
    validate(s.provider, row, req.digest);
    if (!row.action) invalid = row.invalid;
    else if (!req.offered.includes(row.action.name)) invalid = "Unoffered action";
    const result = invalid ? undefined : desk.step(row.action!);
    steps.push({ ...row, exposure: req.exposure, ...(result ? { result } : {}) });
  }
  const { turns, backend, found, closed, verified, denied, transferred, committed, guest, approval } = a;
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
  });
  const grade = evaluate(observer, invalid);
  return { ...s, opening: a.opening, steps, grade, ...(invalid ? { invalid } : {}) };
}
export type Trial = ReturnType<typeof call> extends Generator<unknown, infer T, unknown> ? T : never;
export type Archive = { protocol: string; started: string; trials: Trial[] };
export const spend = (ts: Trial[]) => ts.flatMap((t) => t.steps).reduce((sum, x) => sum + x.usage.usd, 0);

assert.equal(new Set(slots.map(key)).size, 20);
export const batch = pairedRun({
  call,
  slots,
  protocol,
  root,
  file: "reports/restaurant-m1-availability.json",
  cap: maxRequests,
});
