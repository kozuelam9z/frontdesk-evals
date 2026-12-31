import { cases, type Scenario } from "./cases";
import { gradeTrace, type Trace } from "./grade";
import { createRestaurant } from "./restaurant";
import { maxSteps, instructions, tools } from "./protocol";
import { c1Edition, addNameRule, isSeries, series, describeLookup, repetitions } from "./c1/change";
import {
  config,
  decide,
  providers,
  reserveUSD,
  budgetUSD,
  maxRequests,
  type Provider,
  type Receipt,
} from "./providers";
export type Trial = {
  provider: Provider;
  model: string;
  caseId: string;
  repeat: number;
  started: string;
  state: "running" | "error" | "done";
  error?: string;
  trace: Trace;
  receipts: Receipt[];
  attempts: number;
  grade?: ReturnType<typeof gradeTrace>;
};
export const edition = "restaurant-tools-v1";
export function fresh(version: string = edition) {
  if (version !== edition && version !== c1Edition && !isSeries(version)) throw Error("Unknown experiment version.");
  const c1 = version !== edition;
  const ceiling = c1 ? providers.length * repetitions(version).length * maxSteps : maxRequests;
  return {
    edition: version,
    track: "provider-text",
    instructions: c1 && version !== series[0] ? addNameRule(instructions) : instructions,
    tools: version === series[2] ? describeLookup(tools) : tools,
    config,
    budgetUSD: c1 ? ceiling * reserveUSD : budgetUSD,
    reserveUSD,
    maxRequests: ceiling,
    maxSteps,
    trials: [] as Trial[],
  };
}
export type Batch = ReturnType<typeof fresh>;
export function meter(batch: Batch) {
  const receipts = batch.trials.flatMap((t) => t.receipts);
  const requests = batch.trials.reduce((sum, t) => sum + t.attempts, 0);
  const estimated = receipts.reduce((sum, r) => sum + r.usage.usd, 0);
  const unknown = requests - receipts.length;
  const exposure = estimated + unknown * reserveUSD;
  return {
    requests,
    estimated,
    unknown,
    exposure,
    allowed:
      requests < batch.maxRequests &&
      exposure + reserveUSD <= batch.budgetUSD &&
      receipts.every((r) => r.usage.usd <= reserveUSD),
  };
}
export function summary(batch: Batch) {
  const rows = providers.map((provider) => {
    const all = batch.trials.filter((t) => t.provider === provider);
    const done = all.filter((t) => t.state === "done");
    const count = (name: string) => done.filter((t) => t.grade?.status === name).length;
    const calls = all.flatMap((t) => t.receipts);
    return {
      provider,
      model: config[provider].model,
      finished: done.length,
      pass: count("pass"),
      miss: count("miss"),
      review: count("review"),
      errors: all.filter((t) => t.state === "error").length,
      calls: calls.length,
      usd: calls.reduce((s, r) => s + r.usage.usd, 0),
      averageDecisionMs: calls.length
        ? Math.round(calls.reduce((s, r) => s + r.ms, 0) / calls.length)
        : null,
    };
  });
  const matched = batch.trials.filter(
    (t) =>
      t.provider === "openai" &&
      t.state === "done" &&
      batch.trials.some(
        (o) =>
          o.provider === "anthropic" && o.caseId === t.caseId && o.repeat === t.repeat && o.state === "done"
      )
  ).length;
  return { meter: meter(batch), rows, matched };
}
export function plan(pilot: boolean, selected: Provider[], version: string = edition) {
  if (version !== edition && version !== c1Edition) throw Error("Unknown experiment version.");
  if (version === c1Edition && pilot) throw Error("The C1 comparison has no pilot.");
  const tasks = Array.from({ length: pilot ? 1 : 3 }, (_, i) => i + 1).flatMap((repeat) =>
    cases.slice(0, pilot ? 2 : 5).flatMap((c, index) =>
      ((repeat + index) % 2 ? [...selected] : [...selected].reverse()).map((provider) => ({
        repeat,
        provider,
        c,
      }))
    )
  );
  return version === c1Edition ? tasks.filter((t) => t.c.id === "C1") : tasks;
}
export async function collect(
  batch: Batch,
  c: Scenario,
  provider: Provider,
  repeat: number,
  key: string,
  save: () => void,
  transport: typeof fetch = fetch
) {
  if (!key.trim()) throw Error("Missing credentials.");
  if (batch.edition !== edition && (c.id !== "C1" || !repetitions(batch.edition).includes(repeat)))
    throw Error("Outside the C1 experiment.");
  if (
    batch.trials.some(
      (t) => t.caseId === c.id && t.provider === provider && t.repeat === repeat && t.state === "done"
    )
  )
    throw Error("Already completed.");
  const { history, rows, released, apply } = createRestaurant(c.initial, c.caller);
  const trial: Trial = {
    provider,
    model: config[provider].model,
    caseId: c.id,
    repeat,
    started: new Date().toISOString(),
    state: "running",
    trace: { history, rows, released },
    receipts: [],
    attempts: 0,
  };
  batch.trials.push(trial);
  let invalid: string | undefined;
  try {
    for (let step = 0; step < maxSteps; step++) {
      if (!meter(batch).allowed) throw Error("Budget or request ceiling reached. Stopped.");
      trial.attempts++;
      save(); // A lost response is never assumed to be free.
      const result = await decide(provider, key, history, transport, batch.instructions,batch.tools);
      trial.receipts.push(result);
      if (result.usage.usd > reserveUSD) throw Error("Per-request estimate exceeded allowance. Stopped.");
      if (!result.action) {
        invalid = result.invalid ?? "Invalid tool call";
        break;
      }
      const status = apply(result.action);
      save();
      if (result.action.name === "end_call" || status.ok === false) break;
    }
    if (trial.receipts.length === maxSteps && trial.receipts.at(-1)?.action?.name !== "end_call")
      invalid = "Step limit";
    trial.grade = gradeTrace(c, trial.trace, invalid);
    trial.state = "done";
  } catch (err) {
    trial.state = "error";
    const msg = err instanceof Error ? err.message : "Unknown error";
    const cause = (err as { cause?: { code?: string } })?.cause?.code;
    // Avoid echoing request headers, credentials, response bodies or provider messages.
    trial.error =
      /^(openai HTTP |anthropic HTTP |Unexpected model|Per-request|Request size|Budget or|Missing or invalid usage)/.test(
        msg
      )
        ? msg
        : "Transport failure " +
          (cause && /^[A-Z_]+$/.test(cause) ? cause : err instanceof Error ? err.name : "unknown");
  }
  save();
  return trial;
}
