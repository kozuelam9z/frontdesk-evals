// One-way migration check. Only this comparison imports both the archive
// and the active restaurant. Nothing here collects model decisions.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { RestaurantAgent } from "../../../domains/restaurant/current/agent.ts";
import { parseAction, maxSteps, tools, prompt } from "../../../domains/restaurant/current/contract.ts";
import { hasBookingConsent } from "../../../domains/restaurant/current/guardrails.ts";
import { policies } from "./cancellation/arms.ts";
import { calls, cases, startCall } from "./callers.ts";
import * as original from "../live/lifecycle/contract.ts";
import { Desk } from "../live/lifecycle/desk.ts";
import { startCase, type Snapshots } from "../live/lifecycle/scenarios.ts";
import { ReleaseDesk } from "../live/lifecycle/regression/release.ts";
import { evaluate } from "../live/lifecycle/regression/study.ts";
import { protocol, root, request, type Archive } from "../live/lifecycle/final/study.ts";
import { requestBody, providers } from "./providers.ts";

// Project the public state into the old grader's input without executing
// historical business logic on the current database.
function observation(s: RestaurantAgent | Desk) {
  const {
    backend,
    turns,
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
  } = s;
  return {
    backend,
    turns,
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
  };
}

const saved: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
assert.equal(saved.protocol, protocol);
assert.equal(maxSteps, original.maxSteps);
assert.equal(prompt, original.prompt);
assert.deepEqual(tools, original.tools);
const trials = saved.trials.filter((t) => t.arm === "after");
assert.equal(trials.length, 120);

const byCase = new Map(cases.map((id) => [id, { id, calls: 0, decisions: 0, passes: 0, database: 0 }]));
let decisions = 0,
  authorized = 0,
  fallbacks = 0;
for (const provider of providers) {
  for (let repeat = 1; repeat <= 5; repeat++) {
    const states: Snapshots = {};
    const group = trials.filter((t) => t.provider === provider && t.repeat === repeat);
    assert.deepEqual(
      group.map((t) => t.id),
      cases,
    );
    for (const trial of group) {
      const { id } = trial;
      const label = provider + "/" + id + "/" + repeat;
      const { db, source } = startCase(id, states);
      assert.equal(source, trial.source, label);
      assert.equal(calls[id], trial.caller, label);
      if (source.startsWith("fixture-")) fallbacks++;
      const control = new ReleaseDesk(id, structuredClone(db));
      const current = startCall(id, db, policies.A);
      assert.deepEqual(observation(current), observation(control), label);
      for (const [i, row] of trial.decisions.entries()) {
        const at = label + " step " + (i + 1);
        const frozen = request(provider, control, "after");
        const input = current.request();
        const body = requestBody(provider, input.history, input.prompt, input.tools);
        assert.equal(createHash("sha256").update(body).digest("hex"), row.digest, at);
        assert.equal(body, frozen.body, at);
        assert.deepEqual(frozen.exposure, trial.exposure[i], at);
        assert.equal(current.pending, trial.exposure[i].pending, at);
        assert.equal(hasBookingConsent(current), trial.exposure[i].approved, at);
        assert.equal(
          input.tools.some((t) => t.name === "book_reservation"),
          trial.exposure[i].visible,
          at,
        );
        if (hasBookingConsent(current)) authorized++;
        decisions++;
        if (!row.action) {
          assert(row.invalid && i === trial.decisions.length - 1, at);
          break;
        }
        const action = parseAction(row.action.name, row.action.args);
        assert.deepEqual(action, row.action, at);
        assert(
          input.tools.some((t) => t.name === action.name),
          at,
        );
        control.step(row.action);
        const result = current.step(action);
        assert.deepEqual(result, trial.results[i], at);
        assert.deepEqual(observation(current), observation(control), at);
      }
      const invalid = trial.decisions.at(-1)?.invalid;
      assert(current.finished || invalid, label);
      const gradeInput = Object.assign(new Desk(id, structuredClone(control.start)), observation(current));
      const grade = evaluate(gradeInput, invalid);
      assert.deepEqual(grade, trial.grade, label);
      const row = byCase.get(id)!;
      row.calls++;
      row.decisions += trial.decisions.length;
      if (grade.pass) row.passes++;
      if (grade.calendar) row.database++;
      states[id] = db;
    }
  }
}
const rows = [...byCase.values()];
const passes = rows.reduce((n, r) => n + r.passes, 0);
const calendars = rows.reduce((n, r) => n + r.database, 0);
assert.deepEqual(
  { decisions, passes, calendars, authorized, fallbacks },
  { decisions: 604, passes: 99, calendars: 119, authorized: 40, fallbacks: 2 },
);
console.table(rows);
console.log(
  "Final After vs phase-one control A · " +
    trials.length +
    " calls · " +
    decisions +
    " request bodies, tool results and state transitions matched",
);
console.log(
  "Frozen grader · " +
    passes +
    "/120 process · " +
    calendars +
    "/120 database · " +
    fallbacks +
    " fallback inputs · offline",
);
