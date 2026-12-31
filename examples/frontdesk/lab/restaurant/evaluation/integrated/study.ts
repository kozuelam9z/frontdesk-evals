import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { applyRestaurantPolicy } from "../../../../domains/restaurant/current/index.ts";
import { maxSteps } from "../../../../domains/restaurant/current/contract.ts";
import {
  hasBookingConsent,
  immediateCancellation,
  verifiedCancellation,
} from "../../../../domains/restaurant/current/guardrails.ts";
import { executionState } from "../../../../domains/restaurant/current/execution.ts";
import { availableTarget } from "../../../../domains/restaurant/current/availability.ts";
import { incompleteResponse } from "../../../../domains/restaurant/current/completeness.ts";
import { startCall, cases, calls, type Case } from "../callers.ts";
import { policies } from "../cancellation/arms.ts";
import { budgetUSD, providers, requestBody, type Provider } from "../providers.ts";
import { validate, decision, type Decision } from "../paired-run.ts";
import { Desk } from "../../live/lifecycle/desk.ts";
import { startCase, type Snapshots } from "../../live/lifecycle/scenarios.ts";
import { evaluate } from "../../live/lifecycle/regression/study.ts";

export const root = new URL("./", import.meta.url);
const hash = createHash("sha256");
for (const name of [
  "plan.md",
  "study.ts",
  "checks.ts",
  "collection.ts",
  "../paired-run.ts",
  "../providers.ts",
  "../callers.ts",
  "../cancellation/arms.ts",
  ...["index", "agent", "contract", "availability", "execution", "guardrails", "handoff", "completeness"].map(
    (x) => "../../../../domains/restaurant/current/" + x + ".ts",
  ),
  "../../../../domains/restaurant/tools.ts",
  "../../../../data/domains/restaurant/db.json",
  "../../live/lifecycle/desk.ts",
  "../../live/lifecycle/scenarios.ts",
  "../../live/lifecycle/grade.ts",
  "../../live/lifecycle/regression/study.ts",
])
  hash.update(readFileSync(new URL(name, root)));
export const protocol = hash.digest("hex");
export const arms = ["before", "after"] as const;
export type Arm = (typeof arms)[number];
export const chain = ["A1", "M2", "M1", "C2", "C3"] as const;
export const lanes = providers.flatMap((provider) =>
  Array.from({ length: 5 }, (_, i) => ({ provider, repeat: i + 1 })),
);
export const cap = cases.length * lanes.length * arms.length * maxSteps;
assert.equal(cap, 2400);
export type Tag = { provider: Provider; repeat: number; arm: Arm; id: Case };
export type Key = Tag & { step: number; digest: string };
export type Item = Key & Decision;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
export function setup(id: Case, arm: Arm, finished: Snapshots) {
  const { db, source } = startCase(id, finished);
  const observer = new Desk(id, structuredClone(db));
  const agent = startCall(id, db, arm === "before" ? policies.A : undefined);
  // These two fixture openings explicitly request a modification.
  const intent = id === "M1" || id === "M2" ? "update" : agent.cancellation ? "cancel" : undefined;
  const desk = arm === "before" ? agent : applyRestaurantPolicy(agent, intent);
  function request(provider: Provider) {
    const { prompt, history, tools } = desk.request();
    const body = requestBody(provider, history, prompt, tools);
    const offered = tools.map((t) => t.name);
    const approved = hasBookingConsent(agent);
    const state = executionState(agent);
    const match = availableTarget(agent);
    const verified = verifiedCancellation(agent);
    const cancel = immediateCancellation(agent);
    const transferred = agent.transferred;
    const exposure = {
      offered,
      approved,
      state,
      match,
      verified,
      cancel,
      transferred,
      pending: agent.pending,
    };
    if (arm === "after" && transferred) assert.deepEqual(offered, ["end_call"]);
    else {
      assert.equal(offered.includes("book_reservation"), approved);
      if (agent.pending) assert(!offered.includes("confirm_change"));
      if (arm === "after") {
        assert.equal(offered.includes("cancel_reservation"), cancel);
        assert.equal(offered.includes("read_reservation"), state !== "approved");
        if ((intent === "update" && !match) || (intent === "cancel" && !verified))
          assert(!offered.includes("confirm_change"));
      }
    }
    return { body, digest: digest(body), exposure };
  }
  function grade(invalid?: string) {
    const {
      turns,
      backend,
      guest,
      found,
      checked,
      target,
      offered,
      selected,
      changed,
      denied,
      approval,
      committed,
      timedOut,
      verified,
      transferred,
      closed,
    } = agent;
    Object.assign(observer, {
      turns,
      backend,
      guest,
      found,
      checked,
      target,
      offered,
      selected,
      changed,
      denied,
      approval,
      committed,
      timedOut,
      verified,
      transferred,
      closed,
    });
    return evaluate(observer, invalid);
  }
  return { db, source, agent, desk, request, grade };
}

export function* lane(provider: Provider, repeat: number) {
  const finished: Record<Arm, Snapshots> = { before: {}, after: {} };
  const trials = [];
  for (const [i, id] of cases.entries()) {
    const order = (i + repeat - 1 + providers.indexOf(provider)) % 2 ? [...arms].reverse() : arms;
    const sides = { before: setup(id, "before", finished.before), after: setup(id, "after", finished.after) };
    assert.deepEqual(sides.before.db, sides.after.db);
    for (const arm of order) {
      const tag = { provider, repeat, id, arm };
      const { db, source, agent, desk, request, grade } = sides[arm];
      assert.equal(agent.opening, calls[id]);
      const steps = [];
      let invalid: string | undefined;
      while (!desk.finished && !invalid) {
        const { body, digest, exposure } = request(provider);
        const key: Key = { ...tag, step: steps.length + 1, digest };
        const row: Item = yield { body, key };
        assert.deepEqual(
          {
            provider: row.provider,
            repeat: row.repeat,
            id: row.id,
            arm: row.arm,
            step: row.step,
            digest: row.digest,
          },
          key,
        );
        validate(provider, row, digest);
        if (!row.action) invalid = row.invalid;
        else if (!exposure.offered.includes(row.action.name)) invalid = "Unoffered action";
        const result = invalid ? undefined : desk.step(row.action!);
        steps.push({
          ...decision(row),
          exposure,
          withheld: result?.blocked === incompleteResponse,
          ...(result ? { result } : {}),
        });
      }
      const score = grade(invalid);
      finished[arm][id] = db;
      trials.push({
        ...tag,
        source,
        opening: agent.opening,
        steps,
        grade: score,
        ...(invalid ? { invalid } : {}),
      });
    }
  }
  return trials;
}
export function replayLane(provider: Provider, repeat: number, rows: Item[]) {
  const run = lane(provider, repeat);
  let next = run.next();
  for (const row of rows) {
    if (row.provider !== provider || row.repeat !== repeat) continue;
    assert(!next.done);
    next = run.next(row);
  }
  return { run, next };
}
export function archive(started: string, rows: Item[]) {
  const trials = lanes.flatMap(({ provider, repeat }) => {
    const { next } = replayLane(provider, repeat, rows);
    assert(next.done, "Incomplete lane");
    return next.value;
  });
  assert.equal(trials.length, 240);
  assert.equal(trials.flatMap((t) => t.steps).length, rows.length);
  assert(rows.length <= cap && rows.reduce((s, r) => s + r.usage.usd, 0) <= budgetUSD);
  return { protocol, started, trials };
}
export type Archive = ReturnType<typeof archive>;
export type Trial = Archive["trials"][number];
export const spend = (ts: Trial[]) => ts.flatMap((t) => t.steps).reduce((v, r) => v + r.usage.usd, 0);
