import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { requestBody, type Provider } from "../../providers.ts";
import { prompt, type Turn } from "../contract.ts";
import type { Arm } from "../a1/confirmation.ts";
import type { ChoiceDesk } from "../ambiguity/guard.ts";
import { job } from "../study.ts";

type Result = Turn["result"];
function stripCapacity(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const { table: _, ...rest } = value as Result;
  return rest;
}

// Only change the model view. The simulator, consent checks and grader keep the original results.
export function visibleResult(result: Result, arm: Arm): Result {
  if (arm === "before") return result;
  const { table: _, ...out } = result;
  if (Array.isArray(out.alternatives)) out.alternatives = out.alternatives.map(stripCapacity);
  if (out.reservation) out.reservation = stripCapacity(out.reservation);
  return out;
}
export function modelHistory(d: ChoiceDesk, arm: Arm) {
  return d
    .history()
    .map((event) =>
      "tool" in event ? { tool: event.tool, result: visibleResult(event.result, arm) } : event,
    );
}

// Independently remove just table keys in the tool results of the actual serialized
// control request. Caller text, action arguments, tool menus and outer envelope must match.
function audit(p: Provider, before: string, after: string) {
  const envelope = JSON.parse(before);
  const data = JSON.parse(p === "openai" ? envelope.input : envelope.messages[0].content);
  let fields = 0,
    labels = 0;
  for (const event of data.conversation) {
    if (!event.tool) continue;
    event.result = JSON.parse(
      JSON.stringify(event.result, (key, value) => {
        if (key !== "table") return value;
        assert(value === null || /^table_(2|4|6)$/.test(value));
        fields++;
        if (value !== null) labels++;
        return undefined;
      }),
    );
  }
  if (p === "openai") envelope.input = JSON.stringify(data);
  else envelope.messages[0].content = JSON.stringify(data);
  assert.equal(JSON.stringify(envelope) === after, true, "Unexpected tool output change");
  assert.equal(before === after, fields === 0);
  return { fields, labels };
}
export function auditedJob(p: Provider, d: ChoiceDesk, arm: Arm) {
  assert.equal(d.condition, "after");
  assert.equal(d.arm, "after");
  assert.equal(
    d.menu().some((t) => t.name === "confirm_change"),
    !d.awaitingChoice,
  );
  const baseline = job(p, d);
  const after = requestBody(p, modelHistory(d, "after"), prompt, d.menu());
  const { fields, labels } = audit(p, baseline.body, after);
  const body = arm === "before" ? baseline.body : after;
  const digest = createHash("sha256").update(body).digest("hex");
  return {
    body,
    key: { ...baseline.key, digest },
    exposure: { fields, labels, shown: arm === "before" ? labels : 0 },
  };
}
