import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { config, budgetUSD, reserveUSD } from "../providers.ts";
import { parseAction } from "../../../../domains/restaurant/current/contract.ts";
import {
  maxRequests,
  protocol,
  slots,
  key,
  replay,
  publicDecision,
  type PrivateDecision,
  type Archive,
} from "./study.ts";

export const file = "reports/restaurant-execution-state.json";
export type State = {
  started: string;
  protocol: string;
  records: Record<string, PrivateDecision[]>;
  pending: Record<string, string>;
  errors: string[];
};
export function meter(state: State) {
  const rows = Object.values(state.records).flat();
  const outstanding = Object.keys(state.pending).length;
  const spent = rows.reduce((sum, r) => sum + r.usage.usd, 0);
  const unpriced = outstanding + state.errors.length;
  return { spent, unpriced, requests: rows.length + unpriced };
}
export function canStart(spent: number, unpriced: number, requests: number) {
  return requests < maxRequests && spent + (unpriced + 1) * reserveUSD < budgetUSD;
}
export function load(fresh = false): State {
  if (fresh && !existsSync(file))
    return { started: new Date().toISOString(), protocol, records: {}, pending: {}, errors: [] };
  const state: State = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(state.protocol, protocol, "Protocol changed. Preserve the previous run.");
  assert.equal(Object.keys(state.pending).length, 0, "Reconcile outstanding requests before resuming");
  const ids = new Set<string>();
  for (const [id, rows] of Object.entries(state.records)) {
    const slot = slots.find((s) => key(s) === id);
    assert(slot);
    for (const r of rows) {
      assert(r.responseId && !ids.has(r.responseId) && r.requestId);
      ids.add(r.responseId);
      assert.equal(r.model, config[slot.provider].model);
      if (!r.action) continue;
      assert.equal(r.calls.length, 1);
      const c = r.calls[0] as { type: string; name: string; arguments: string; input: unknown };
      const open: boolean = slot.provider === "openai";
      assert.equal(c.type, open ? "function_call" : "tool_use");
      assert.deepEqual(parseAction(c.name, open ? JSON.parse(c.arguments) : c.input), r.action);
    }
  }
  return state;
}
export function archive(state: State): Archive {
  const budget = meter(state);
  assert(budget.spent + budget.unpriced * reserveUSD <= budgetUSD && budget.requests <= maxRequests);
  assert.equal(budget.unpriced, 0, "Require reconciliation of any unmetered attempts.");
  return {
    started: state.started,
    protocol,
    trials: slots.map((s) => replay(s, state.records[key(s)].map(publicDecision))),
  };
}
