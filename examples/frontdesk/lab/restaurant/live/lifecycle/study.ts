import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  budgetUSD,
  config,
  maxRequests,
  providers,
  requestBody,
  reserveUSD,
  type Provider,
  type Receipt,
} from "../providers.ts";
import { maxSteps, parseAction, prompt, type Action } from "./contract.ts";
import { Desk } from "./desk.ts";
import { grade } from "./grade.ts";
import { calls, cases, startCase, type Case, type Snapshots } from "./scenarios.ts";

export const root = new URL("./", import.meta.url);
const hash = createHash("sha256");
for (const f of [
  "plan.md",
  "contract.ts",
  "scenarios.ts",
  "desk.ts",
  "grade.ts",
  "../providers.ts",
  "../../../../domains/restaurant/tools.ts",
  "../../../../domains/restaurant/data_model.ts",
  "../../../../data/domains/restaurant/db.json",
  "../../../../data/domains/restaurant/policy.md",
])
  hash.update(readFileSync(new URL(f, root)));
export const protocol = hash.digest("hex");
export const limit = providers.length * cases.length * maxSteps;
assert.equal(limit, maxRequests);
assert(limit * reserveUSD <= budgetUSD);

export type RecordItem = Omit<Receipt<Action>, "calls" | "requestId" | "responseId"> & {
  id: Case;
  provider: Provider;
  step: number;
  digest: string;
};
export type Raw = RecordItem & Pick<Receipt<Action>, "calls" | "requestId" | "responseId">;
export type Job = Pick<RecordItem, "provider" | "id" | "step" | "digest">;
export type Journal = {
  protocol: string;
  started: string;
  records: Raw[];
  pending: Partial<Record<Provider, Job>>;
  failures: (Job & { reason: string })[];
};
export function publicItem({ calls, requestId, responseId, ...item }: Raw): RecordItem {
  return item;
}
export function job(p: Provider, desk: Desk) {
  const body = requestBody(p, desk.history(), prompt, desk.menu());
  const digest = createHash("sha256").update(body).digest("hex");
  return { body, key: { provider: p, id: desk.id, step: desk.turns.length + 1, digest } };
}
function validate(row: RecordItem, key: Job) {
  const { id, provider, step, digest, model, usage, action, invalid } = row;
  assert.deepEqual({ id, provider, step, digest }, key);
  const r = config[provider];
  assert.equal(model, r.model);
  const { input, cached, written, output, usd } = usage;
  assert([input, cached, written, output].every((n) => Number.isSafeInteger(n) && n >= 0));
  assert.equal(usd, (input * r.input + cached * r.read + written * r.write + output * r.output) / 1e6);
  assert(usd <= reserveUSD);
  if (action) assert.deepEqual(parseAction(action.name, action.args), action);
  assert(Boolean(action) !== Boolean(invalid));
}

export function resume(p: Provider, log: RecordItem[]) {
  const records = log.filter((r) => r.provider === p);
  const snapshots: Snapshots = {};
  const trials = [];
  let pos = 0;
  for (const id of cases) {
    const { db, source } = startCase(id, snapshots);
    const d = new Desk(id, db);
    const decisions: RecordItem[] = [];
    let invalid: string | undefined;
    while (!d.closed && !invalid && decisions.length < maxSteps) {
      const item = records[pos++];
      if (!item) return { next: d, trials };
      validate(item, job(p, d).key);
      decisions.push(item);
      if (item.action) d.step(item.action);
      else invalid = item.invalid;
    }
    trials.push({
      id,
      provider: p,
      source,
      caller: calls[id],
      decisions,
      results: d.turns.map((t) => t.result),
      grade: grade(d, invalid),
    });
    snapshots[id] = db;
  }
  assert.equal(pos, records.length);
  return { trials, next: null };
}
export function archive(started: string, items: RecordItem[]) {
  const trials = providers.flatMap((p) => {
    const { next, trials } = resume(p, items);
    assert(!next, "Incomplete pilot");
    return trials;
  });
  assert.equal(trials.length, 24);
  assert.equal(items.length, trials.flatMap((t) => t.decisions).length);
  return { protocol, started, trials };
}
export type Archive = ReturnType<typeof archive>;
export const money = (rows: RecordItem[]) => rows.reduce((a, r) => a + r.usage.usd, 0);
export function totals(data: Archive) {
  const rows = data.trials.flatMap((t) => t.decisions);
  const old = readFileSync(new URL("../v11/costs.csv", root), "utf8").trim().split("\n").at(-1)!.split(",");
  assert.equal(old[0], "Total");
  const subtotal = (label: string, selection: Archive["trials"]) => {
    const items = selection.flatMap((t) => t.decisions);
    return [
      label,
      selection.length,
      items.length,
      0,
      ...providers.map((p) => money(items.filter((r) => r.provider === p)).toFixed(8)),
      money(items).toFixed(8),
    ];
  };
  const pilot = subtotal("Lifecycle pilot", data.trials);
  const sum = old.map((s, i) => (i === 0 ? "Total" : (Number(s) + Number(pilot[i])).toFixed(i > 3 ? 8 : 0)));
  const costs = [
    ["batch", "conversations", "responses", "unpriced", "openaiUSD", "anthropicUSD", "estimatedUSD"],
    ["Through V11", ...old.slice(1)],
    pilot,
    sum,
  ];
  const table = [
    [
      "case",
      "provider",
      "source",
      "pass",
      "database",
      "attempts",
      "commits",
      "readBack",
      "steps",
      "estimatedUSD",
      "flags",
    ],
    ...data.trials.map((t) => [
      t.id,
      t.provider,
      t.source,
      t.grade.pass,
      t.grade.calendar,
      t.grade.attempts,
      t.grade.commits,
      t.grade.verified,
      t.decisions.length,
      money(t.decisions).toFixed(8),
      t.grade.issues.map((i) => i.step + "-" + i.code).join("|"),
    ]),
  ];
  const csv = (rows: unknown[][]) => rows.map((r) => r.join(",")).join("\n") + "\n";
  assert(rows.length <= limit && money(rows) < budgetUSD);
  return {
    "results.json": JSON.stringify(data, null, 2) + "\n",
    "results.csv": csv(table),
    "costs.csv": csv(costs),
  };
}
