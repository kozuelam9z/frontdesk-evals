import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { providers } from "../../providers.ts";
import { arms } from "../a1/confirmation.ts";
import { csv, dollars } from "../regression/metrics.ts";
import { root, type Trial } from "./study.ts";

// Add actual batches once. Check carried balances in 1e-8 USD units.
const header = [
  "batch",
  "conversations",
  "responses",
  "unpriced",
  "openaiUSD",
  "anthropicUSD",
  "estimatedUSD",
];
function total(label: string, rows: string[][]) {
  const sums = header.map((_, i) =>
    i ? rows.reduce((n, r) => n + Math.round(Number(r[i]) * (i > 3 ? 1e8 : 1)), 0) : 0,
  );
  assert.equal(sums[4] + sums[5], sums[6]);
  return [label, ...sums.slice(1).map((v, i) => (i < 3 ? String(v) : (v / 1e8).toFixed(8)))];
}
export function costs(ts: Trial[]) {
  const batches: string[][] = [],
    phases: string[][] = [];
  const add = (label: string, rows: string[][]) => {
    phases.push(total(label, rows));
    batches.push(...rows);
  };
  for (const [label, path] of [
    ["Booking and cancellation through V11", "../../v11"],
    ["Lifecycle pilot", ".."],
    ["Selected offer", "../a1"],
    ["Ambiguity", "../ambiguity"],
    ["Tool output", "../output"],
    ["First regression", "../regression"],
    ["First availability", "../first-availability"],
    ["Confirmation number", "../confirmation-number"],
    ["Booking consent", "../booking-consent"],
  ]) {
    const rows = readFileSync(new URL(path + "/costs.csv", root), "utf8")
      .trim()
      .split("\n")
      .map((r) => r.split(","));
    assert.deepEqual(rows.shift(), header);
    if (batches.length) {
      const prev = rows.shift()!;
      assert(prev[0].startsWith("Through "));
      assert.deepEqual(prev, total(prev[0], batches));
    }
    const expected = rows.pop();
    add(label, rows);
    assert.deepEqual(total("Total", batches), expected);
  }
  add(
    "Final regression",
    arms.map((arm) => {
      const part = ts.filter((t) => t.arm === arm);
      return [
        "Final regression " + arm,
        String(part.length),
        String(part.flatMap((t) => t.decisions).length),
        "0",
        ...providers.map((p) => dollars(part.filter((t) => t.provider === p))),
        dollars(part),
      ];
    }),
  );
  const balance = total("Total", batches);
  assert.deepEqual(total("Total", phases), balance);
  return { "costs.csv": csv([header, ...batches, balance]), "rounds.csv": csv([header, ...phases, balance]) };
}
