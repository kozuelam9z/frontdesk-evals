import { z } from "zod";
import { plan } from "../../../agent/session";
import { development, beforeRouting } from "../cancellation/compare";
import { evaluate } from "../scenarios/suite";
import { report as metrics } from "../metrics/report";
import { compare, sameContract, type Comparison } from "./compare";
import { single, snapshot } from "./local";
import { modelRows } from "./models";
import baseline from "./baseline.json";

const localRows = z.array(z.object({
  id: z.string(), contract: z.record(z.string(), z.unknown()), n: z.literal(1),
  passed: z.union([z.literal(0), z.literal(1)]), process: z.null(), pending: z.literal(0),
  risks: z.record(z.string(), z.number().int().nonnegative()), evidence: z.array(z.string()),
}));

export function localChecks(current: ReturnType<typeof snapshot>) {
  const { single, branches, ...settings } = current;
  const { single: before, branches: sites, ...original } = baseline;
  if (!sameContract(original, settings)) throw Error("Local calendar or location setup changed");
  return [
    compare("Single location", localRows.parse(before), single),
    compare("Multiple locations", localRows.parse(sites), branches),
  ];
}

// A teaching control only. Keep it out of the real candidate and every CI total.
export function demonstration() {
  const before = localRows.parse(baseline.single);
  const after = before.map((row) => {
    if (!["B02", "C02", "S01"].includes(row.id)) return row;
    const c = development.find((c) => c.id === row.id)!;
    return single(c, evaluate(c, c.utterance, (s, input) => {
      if (c.id === "S01") return beforeRouting(s, input);
      const decision = plan(s, input);
      if (c.id === "B02") decision.turn.guests = 3;
      else decision.turn.intent = "staff";
      return decision;
    }));
  });
  return compare("Simulated change", before, after);
}

export function report(extra: Comparison[] = [], current = snapshot()) {
  const [original, retest] = metrics().tracks;
  const version = (v: string) => modelRows(retest.entries.filter((r) => r.version === v));
  const v1 = version("v1"), v2 = version("v2"), v3 = version("v3");
  const checks = [
    ...localChecks(current),
    compare("C1 · V1 to V2", v1, v2),
    compare("C1 · V2 to V3", v2, v3),
    ...extra,
  ];
  const known = [...new Set(original.entries.map((r) => r.caseId))].sort();
  const repeated = new Set(retest.entries.map((r) => r.caseId));
  return {
    version: "restaurant-regression-v1",
    ok: checks.every((c) => c.ok),
    baseline: "Local replay versus regression/baseline.json. Model comparisons use saved text runs only.",
    untestedInRetest: known.filter((id) => !repeated.has(id)),
    checks,
  };
}
