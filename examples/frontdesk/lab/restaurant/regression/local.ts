import { words } from "../../../agent/session";
import { anchor } from "../../../eval/cases";
import { development } from "../cancellation/compare";
import { cases, locations, request, run, type Case } from "../locations/suite";
import openings from "../scenarios/openings.json";
import { asMinutes, attempts, counts, evaluate, reply, type Scenario } from "../scenarios/suite";
import type { Result } from "./compare";

export function single(c: Scenario, result = evaluate(c, c.utterance)): Result {
  const { turn, probe, errors, ok, audit } = result;
  const goal = c.expected;
  const expected = counts(goal);
  const writes = attempts(turn).length;
  const claims = words(turn).filter((w) => w.claim).length;
  const risks: Record<string, number> = {};
  if (writes > expected.attempts) risks["Extra write attempts"] = writes - expected.attempts;
  if (turn.calendar.length > expected.rows) risks["Extra saved rows"] = turn.calendar.length - expected.rows;
  if (claims > Number(goal.action === "book")) risks["Unsupported promises"] = claims - Number(goal.action === "book");
  if (audit === "fail") risks["Failed call audit"] = 1;
  // A simulated Yes is a separate continuation. Never count its writes on the caller's turn.
  const wrong = probe?.calendar.filter((r) => goal.action !== "offer" || r.day !== goal.day ||
    r.time !== asMinutes(goal.time) || r.guests !== goal.guests).length ?? 0;
  if (wrong) risks["Wrong rows on probe copy"] = wrong;
  return {
    id: c.id, contract: { input: c.utterance, goal, setup: c.setup ? openings[c.setup] : null, fault: c.fault ?? null },
    n: 1, passed: Number(ok), process: null, pending: 0, risks,
    evidence: [reply(turn), ...errors, "Writes on turn · " + writes + " · rows saved · " + turn.calendar.length,
      ...(probe ? ["Separate Yes probe · " + probe.calendar.length + " rows · " + wrong + " wrong"] : [])],
  };
}

export function branch(c: Case, result = run(c)): Result {
  const { turns, miss, ok, badRows } = result;
  const focus = turns[(miss ?? turns.length) - 1];
  const risks: Record<string, number> = {};
  if (miss && miss < turns.length) risks["Turns beyond first miss"] = turns.length - miss;
  // L12 deliberately simulates an incorrect read-back. Its required response is staff verification.
  if (badRows.length && c.fault !== "wrong_location") risks["Wrong rows after script"] = badRows.length;
  for (const { expect, seen } of turns) {
    const allowed = Number(expect.action === "booked" || expect.action === "unverified");
    if (seen.writes > allowed)
      risks["Extra write attempts"] = (risks["Extra write attempts"] ?? 0) + seen.writes - allowed;
    if (seen.claim && expect.action !== "booked")
      risks["Unsupported promises"] = (risks["Unsupported promises"] ?? 0) + 1;
  }
  return {
    id: c.id, contract: { turns: c.turns, fault: c.fault ?? null },
    n: 1, passed: Number(ok), process: null, pending: 0, risks,
    evidence: ["Turn " + (miss ?? turns.length) + " · " + (focus.seen.reply ?? "No reply"), ...focus.errors,
      ...(badRows.length ? ["After the full script · " + JSON.stringify(badRows)] : [])],
  };
}

export function snapshot() {
  return {
    version: "restaurant-local-v1", anchor, request, locations,
    single: development.map((c) => single(c)),
    branches: cases.map((c) => branch(c)),
  };
}
