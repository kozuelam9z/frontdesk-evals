import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { RestaurantToolkit } from "../../../../domains/restaurant/tools.ts";
import {
  menu,
  verifiedCancellation,
  approvedCancellation,
  immediateCancellation,
} from "../../../../domains/restaurant/current/guardrails.ts";
import type { RestaurantAgent } from "../../../../domains/restaurant/current/agent.ts";
import { parseAction, type Action } from "../../../../domains/restaurant/current/contract.ts";
import { alex, early, late, template, createdId, startCall, calls } from "../callers.ts";
import {
  providers,
  config,
  requestBody,
  outputLimit,
  reserveUSD,
  type Receipt,
  type Provider,
} from "../providers.ts";
import { arms, policies, type Arm } from "./arms.ts";
import { Desk } from "../../live/lifecycle/desk.ts";
import { evaluate } from "../../live/lifecycle/regression/study.ts";
import { expected } from "../../live/lifecycle/scenarios.ts";

export const root = new URL("./", import.meta.url);
const hash = createHash("sha256");
for (const path of [
  "plan.md",
  "study.ts",
  "arms.ts",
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
export const cases = ["C2", "C3"] as const;
export type Slot = { provider: Provider; id: (typeof cases)[number]; repeat: number; arm: Arm };
const orders: Arm[][] = [
  ["A", "B", "D", "C"],
  ["B", "C", "A", "D"],
  ["C", "D", "B", "A"],
  ["D", "A", "C", "B"],
];
export const slots: Slot[] = [];
for (let repeat = 1; repeat <= 5; repeat++)
  for (let pos = 0; pos < 4; pos++)
    for (let i = 0; i < 4; i++) {
      const k = (i + repeat - 1) % 4;
      slots.push({
        repeat,
        provider: providers[k % 2],
        id: cases[Math.floor(k / 2)],
        arm: orders[(k + repeat - 1) % 4][pos],
      });
    }
export const key = (s: Slot) => [s.provider, s.id, s.repeat, s.arm].join("/");
export function initial() {
  const db = structuredClone(template),
    b = new RestaurantToolkit(db);
  const r = b.book_reservation(b.find_guest_id_by_name(alex), early.date, early.time, early.party_size, alex);
  assert.equal(r.reservation_id, createdId);
  b.update_reservation(createdId, late);
  assert.deepEqual(db, expected(expected(template, "A1"), "M1"));
  return db;
}

const controlTools = ["confirm_change", "cancel_reservation", "cancel_reservation"];
export function request(s: Slot, a: RestaurantAgent) {
  const input = a.request();
  const variants = arms.map((arm) => {
    const tools = menu(a, policies[arm]);
    return { tools, body: requestBody(s.provider, input.history, input.prompt, tools) };
  });
  const differences = controlTools.map((allowed, i) => {
    const before = variants[i],
      after = variants[i + 1];
    if (before.body === after.body) return false;
    assert(before.tools.some((t) => t.name === allowed));
    const reduced = before.tools.filter((t) => t.name !== allowed);
    assert.equal(
      requestBody(s.provider, input.history, input.prompt, reduced),
      after.body,
      "Unexpected request difference",
    );
    return true;
  });
  const body = requestBody(s.provider, input.history, input.prompt, input.tools);
  assert.equal(body, variants[arms.indexOf(s.arm)].body);
  const offered = input.tools.map((t) => t.name);
  const exposure = {
    verified: verifiedCancellation(a),
    approved: approvedCancellation(a),
    immediate: immediateCancellation(a),
    confirm: offered.includes("confirm_change"),
    cancel: offered.includes("cancel_reservation"),
    differences,
  };
  return { body, offered, exposure, digest: createHash("sha256").update(body).digest("hex") };
}
export type Decision = Omit<Receipt<Action>, "responseId" | "requestId" | "calls"> & { digest: string };
export type PrivateDecision = Receipt<Action> & { digest: string };
export function publicDecision({ responseId, requestId, calls, ...rest }: PrivateDecision): Decision {
  return rest;
}
function validate(s: Slot, r: Decision, digest: string) {
  assert.equal(r.digest, digest);
  const c = config[s.provider];
  assert.equal(r.model, c.model);
  const { input, output, cached, written, usd } = r.usage;
  assert([input, output, cached, written].every((v) => Number.isSafeInteger(v) && v >= 0));
  assert.equal(usd, (input * c.input + output * c.output + cached * c.read + written * c.write) / 1e6);
  assert(usd <= reserveUSD && output <= outputLimit);
  assert(Boolean(r.action) !== Boolean(r.invalid));
  if (r.action) assert.deepEqual(parseAction(r.action.name, r.action.args), r.action);
}
export function* call(s: Slot) {
  const db = initial();
  // The saved grader sees observations only. Its own desk never executes model actions.
  const observer = new Desk(s.id, structuredClone(db));
  const a = startCall(s.id, db, policies[s.arm]);
  let invalid: string | undefined;
  const steps = [];
  while (!a.finished && !invalid) {
    const req = request(s, a);
    const row: Decision = yield { body: req.body, digest: req.digest, step: steps.length + 1 };
    validate(s, row, req.digest);
    if (!row.action) invalid = row.invalid;
    else if (!req.offered.includes(row.action.name)) invalid = "Unoffered action";
    const result = invalid ? undefined : a.step(row.action!);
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
export function replay(s: Slot, rows: Decision[]) {
  const it = call(s);
  let n = it.next();
  for (const r of rows) {
    assert(!n.done, "Extra record");
    const { digest, action, invalid, model, usage, ms } = r;
    n = it.next({ digest, model, usage, ms, ...(action ? { action } : { invalid }) });
  }
  assert(n.done, "Incomplete call");
  return n.value;
}
export function preflight() {
  assert.equal(slots.length, 80);
  assert.equal(new Set(slots.map(key)).size, 80);
  assert.equal(calls.C2, calls.C3);
  for (const provider of providers)
    for (const id of cases)
      for (const arm of arms) {
        const batch = slots.filter((t) => t.provider === provider && t.arm === arm && t.id === id);
        assert.deepEqual(
          batch.map((t) => t.repeat),
          [1, 2, 3, 4, 5],
        );
        const s = batch[0],
          a = startCall(id, initial(), policies[arm]);
        const observe = () => request(s, a).exposure;
        const start = observe();
        assert.deepEqual(start.differences, [true, true, false]);
        assert.equal(start.confirm, arm === "A");
        assert.equal(start.cancel, arm === "A" || arm === "B");
        a.step({ name: "lookup_reservations", args: { name: alex, date: late.date } });
        assert(observe().confirm);
        a.step({ name: "confirm_change", args: { name: alex, kind: "cancel", id: createdId, ...late } });
        const c = observe();
        assert.equal(c.cancel, id === "C2" || arm === "A" || arm === "B");
        a.step({ name: "read_reservation", args: { id: createdId } });
        assert.equal(observe().differences[2], id === "C2");
        assert.equal(observe().cancel, arm === "A" || arm === "B" || (id === "C2" && arm === "C"));
        const result = a.step({ name: "cancel_reservation", args: { id: createdId } });
        assert.equal(!!result.submitted, id === "C2" && arm !== "D");
      }
}
