import { parseBookingTurn } from "../../../agent/planner";
import { context, plan, type Decision, type Session } from "../../../agent/session";
import data from "../scenarios/development.json";
import { evaluate, loadCases, stage, attempts, reply, type Scenario } from "../scenarios/suite";

export const development = loadCases(data, "development");
export const cancellation = development.find((c) => c.id === "S01")!;

// Bypass only the new routing step. The simulator, policy, input and grader
// are shared. No expected action or scenario ID reaches a planner.
export function beforeRouting(s: Session, input: string): Decision {
  const start = performance.now();
  const turn = parseBookingTurn(context(s), input);
  return { model: "local-rules-before-cancellation", input, turn, ms: performance.now() - start };
}
export function compare(c: Scenario, input: string) {
  return { id: c.id, input, before: evaluate(c, input, beforeRouting), after: evaluate(c, input, plan) };
}
export function summarize(r: ReturnType<typeof evaluate>) {
  const d = r.turn.decisions.at(-1)!;
  return {
    ok: r.ok,
    intent: d.turn.intent,
    day: d.turn.day,
    guests: d.turn.guests,
    phase: r.turn.phase,
    reply: reply(r.turn),
    writes: attempts(r.turn).length,
    rows: r.turn.calendar.length,
    errors: r.errors,
  };
}
export function rerun() {
  const results = development.map((c) => compare(c, c.utterance));
  const stats = (rows: typeof results) => ({
    total: rows.length,
    before: rows.filter((r) => r.before.ok).length,
    after: rows.filter((r) => r.after.ok).length,
    improved: rows.filter((r) => !r.before.ok && r.after.ok).map((r) => r.id),
    regressed: rows.filter((r) => r.before.ok && !r.after.ok).map((r) => r.id),
    remaining: rows.filter((r) => !r.after.ok).map((r) => r.id),
  });
  return {
    pilot: stats(results.filter((_, i) => stage(development[i]) === "pilot")),
    dev: stats(results),
    results,
  };
}
