import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { requestBody, type Provider } from "../../providers.ts";
import { prompt, type Action } from "../contract.ts";
import { early, startCase } from "../scenarios.ts";
import type { Arm } from "../a1/confirmation.ts";
import { visibleResult } from "../output/view.ts";
import { ReleaseDesk, request } from "../regression/release.ts";

export const cases = ["B3", "E1"] as const;
export type Case = (typeof cases)[number];

export function start(id: Case) {
  const d = new ReleaseDesk(id, startCase(id, {}).db);
  const fixed: Action = { name: "search_availability", args: { ...early } };
  const result = d.step(fixed);
  assert.deepEqual(result, { ...early, available: true, table: "table_4", alternatives: [] });
  assert.deepEqual(d.start, d.backend.db);
  assert(!d.approval && !d.offered && !d.pending);
  return d;
}

// Only the original successful search can expose the capacity label. Each later
// decision sees the same recorded first result and the filtered subsequent tools.
export function turns(d: ReleaseDesk, arm: Arm) {
  return d.turns.map(({ tool, result }, i) => ({
    tool,
    result: visibleResult(result, i === 0 ? arm : "after"),
  }));
}

export function decision(p: Provider, d: ReleaseDesk, arm: Arm) {
  const hidden = request(p, d, "after");
  const shown = requestBody(p, [d.history()[0], ...turns(d, "before")], prompt, d.menu());
  // Compare the serialized API envelopes as well as the nested conversation.
  const outer = JSON.parse(shown);
  const inner = JSON.parse(p === "openai" ? outer.input : outer.messages[0].content);
  const search = inner.conversation[1];
  assert.equal(search.tool.name, "search_availability");
  assert.equal(search.result.table, "table_4");
  delete search.result.table;
  if (p === "openai") outer.input = JSON.stringify(inner);
  else outer.messages[0].content = JSON.stringify(inner);
  assert.equal(JSON.stringify(outer), hidden.body, "Unexpected difference beyond the first table field");
  const body = arm === "before" ? shown : hidden.body;
  const digest = createHash("sha256").update(body).digest("hex");
  return { body, key: { ...hidden.key, digest } };
}
