import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { RestaurantToolkit } from "../../../../domains/restaurant/tools.ts";
import { executionDesk, executionState } from "../../../../domains/restaurant/current/execution.ts";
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
import { Desk } from "../../live/lifecycle/desk.ts";
import { evaluate } from "../../live/lifecycle/regression/study.ts";
import { expected } from "../../live/lifecycle/scenarios.ts";

export const arms = ["before", "after"] as const;
export type Arm = (typeof arms)[number];
export const root = new URL("./", import.meta.url);
const hash = createHash("sha256");
for (const path of [
  "plan.md",
  "study.ts",
  "collect.ts",
  "journal.ts",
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
export const cases = ["M1", "C2"] as const;
export const maxRequests = 400;
export type Slot = { provider: Provider; id: (typeof cases)[number]; repeat: number; arm: Arm };
export const slots: Slot[] = [];
for (let repeat = 1; repeat <= 5; repeat++) {
  for (const [p, provider] of providers.entries())
    for (const [c, id] of cases.entries()) {
      const first = (p + c + repeat - 1) % 2;
      for (const arm of [arms[first], arms[1 - first]]) slots.push({ provider, id, repeat, arm });
    }
}
export const key = (s: Slot) => [s.provider, s.id, s.repeat, s.arm].join("/");
export function initial(id: Slot["id"]) {
  const db = structuredClone(template);
  const b = new RestaurantToolkit(db);
  const r = b.book_reservation(b.find_guest_id_by_name(alex), early.date, early.time, early.party_size, alex);
  assert.equal(r.reservation_id, createdId);
  const booked = expected(template, "A1");
  if (id === "C2") b.update_reservation(createdId, late);
  assert.deepEqual(db, id === "C2" ? expected(booked, "M1") : booked);
  return db;
}
export function request(s: Slot, a: RestaurantAgent) {
  const encode = (data: ReturnType<RestaurantAgent["request"]>) =>
    requestBody(s.provider, data.history, data.prompt, data.tools);
  const before = a.request(),
    after = executionDesk(a).request();
  const state = executionState(a);
  const b = encode(before),
    d = encode(after);
  const expected = JSON.parse(b);
  const phase = state === "approved";
  if (phase) {
    const filtered = expected.tools.filter((t: { name: string }) => t.name !== "read_reservation");
    assert.equal(filtered.length, expected.tools.length - 1);
    expected.tools = filtered;
  }
  assert.equal(JSON.stringify(expected), d, "Only read permission can change");
  const offered = (s.arm === "before" ? before : after).tools.map((t) => t.name);
  assert.equal(offered.includes("read_reservation"), s.arm === "before" || !phase);
  const body = s.arm === "before" ? b : d;
  const digest = (text: string) => createHash("sha256").update(text).digest("hex");
  return {
    offered,
    body,
    digest: digest(body),
    exposure: {
      state,
      read: offered.includes("read_reservation"),
      write: offered.includes(s.id === "M1" ? "update_reservation" : "cancel_reservation"),
      controlDigest: digest(b),
    },
  };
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
  const db = initial(s.id);
  // The saved grader sees observations only. Its own desk never executes model actions.
  const observer = new Desk(s.id, structuredClone(db));
  const a = startCall(s.id, db);
  const desk = s.arm === "after" ? executionDesk(a) : a;
  let invalid: string | undefined;
  const steps = [];
  while (!a.finished && !invalid) {
    const req = request(s, a);
    const row: Decision = yield { body: req.body, digest: req.digest, step: steps.length + 1 };
    validate(s, row, req.digest);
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
  assert.equal(slots.length, 40);
  assert.equal(new Set(slots.map(key)).size, 40);
  for (const provider of providers)
    for (const id of cases)
      for (const arm of arms) {
        const group = slots.filter((s) => s.provider === provider && s.id === id && s.arm === arm);
        assert.deepEqual(
          group.map((s) => s.repeat),
          [1, 2, 3, 4, 5],
        );
        const s = group[0],
          db = initial(id),
          a = startCall(id, db);
        const desk = arm === "after" ? executionDesk(a) : a;
        const check = () => request(s, a).exposure;
        assert.equal(a.opening, calls[id]);
        assert(check().read);
        desk.step({ name: "lookup_reservations", args: { name: alex, date: late.date } });
        if (id === "M1") desk.step({ name: "search_availability", args: late });
        assert(check().read);
        desk.step({
          name: "confirm_change",
          args: { id: createdId, name: alex, kind: id === "M1" ? "update" : "cancel", ...late },
        });
        const state = check();
        assert.equal(state.state, "approved");
        assert.equal(state.read, arm === "before");
        assert(state.write);
        const read: Action = { name: "read_reservation", args: { id: createdId } };
        if (arm === "after") assert.throws(() => desk.step(read), /unavailable/);
        assert.deepEqual(db, initial(id));
        desk.step(
          id === "M1"
            ? { name: "update_reservation", args: { id: createdId, ...late } }
            : { name: "cancel_reservation", args: { id: createdId } },
        );
        assert.equal(check().state, "submitted");
        assert(check().read);
        desk.step(read);
        assert.equal(check().state, "verified");
        assert.deepEqual(db, expected(initial(id), id));
      }
}
