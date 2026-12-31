import { isDeepStrictEqual as equal } from "node:util";
import { wordEdits } from "../../../../eval/word-edits";
import type { Action } from "../protocol";
import { providers } from "../providers";
import { funds, pairedLedger } from "../paired";
export { funds };
import { meter } from "../runner";
import { taylorMetrics } from "../v5/metrics";
import { closingMetrics } from "../v7/metrics";
import { idFor, keyFor, scenario, session, validate, type Batch, type Run } from "./study";
import { lines, type VoiceInput } from "./lines";
import { probe } from "./opening";

function decision(a?: Action) {
  if (!a) return "Invalid call";
  const value = a.name === "end_call" ? a.args.outcome : Object.values(a.args).join(" · ");
  return a.name + "(" + value + ")";
}
function replay(run: Run, input?: VoiceInput) {
  const s = session(run, input);
  const control = input ? session({ ...run, arm: run.arm === "text" ? "voice" : "text" }, input) : null;
  const requests: string[] = [];
  let guardAt: number | null = null;
  const steps = run.receipts.map((r, i) => {
    const current = s.next();
    requests.push(current.body);
    const last = s.sim.trace.history.at(-1)!;
    const line = "caller" in last ? keyFor(last.caller) : null;
    const compare = control && !guardAt ? control.next() : null;
    s.sim.apply(r, run.offered[i]);
    if (compare && control) {
      if (!equal(compare.offered, current.offered)) guardAt = i + 1;
      else {
        control.sim.apply(r, compare.offered);
        if (!equal(control.sim.trace, s.sim.trace) || control.sim.done !== s.sim.done) guardAt = i + 1;
      }
    }
    return { line, action: decision(r.action), canCancel: current.offered.includes("cancel_reservation") };
  });
  const { history } = s.sim.trace;
  const c = scenario(run),
    g = s.sim.grade();
  const { verified, reached } = taylorMetrics(c, s.sim.trace);
  const { earlyEnd, gotName } = closingMetrics(history, c.caller.fullName, reached);
  const calendar = g.checks
    .filter((x) => x.rule === "all_records" || x.rule === "released_inventory")
    .every((x) => x.ok);
  const attempts = run.receipts.filter(
    (r) => r.action?.name === "cancel_reservation" || r.action?.name === "reserve_table"
  ).length;
  const { arm, provider, caseId, repeat } = run;
  return {
    requests,
    summary: {
      arm,
      provider,
      caseId,
      repeat,
      automatic: g.status,
      firstIssue: g.firstIssue as string | null,
      gotName,
      verified,
      reached,
      earlyEnd,
      attempts,
      committed: g.successfulWrites,
      calendar,
      guardAt: guardAt as number | null,
      message: g.message,
      steps,
      usd: run.receipts.reduce((s, r) => s + r.usage.usd, 0),
    },
  };
}
export type Summary = ReturnType<typeof replay>["summary"];
function contrast(text: ReturnType<typeof replay>, voice: ReturnType<typeof replay>) {
  const v = voice.summary,
    t = text.summary;
  const { caseId, provider, repeat } = t;
  const diff = t.steps.findIndex((s, i) => s.action !== v.steps[i]?.action);
  const first = diff < 0 ? (t.steps.length === v.steps.length ? null : t.steps.length + 1) : diff + 1;
  const sameRequest =
    diff < 0 || !voice.requests[diff] ? null : text.requests[diff] === voice.requests[diff];
  const changed = first === null ? Math.max(t.steps.length, v.steps.length) : first;
  const exposed = v.steps.slice(0, changed).some((_, i) => text.requests[i] !== voice.requests[i]);
  return {
    caseId,
    provider,
    repeat,
    first,
    sameRequest,
    exposed,
    gradeChanged: t.automatic !== v.automatic,
  };
}
export function report(batch: Batch) {
  validate(batch);
  const done = batch.trials.filter((t) => t.state === "done");
  const rows = done.map((t) => replay(t, batch.recording));
  const pairs = rows.flatMap((t) => {
    if (t.summary.arm !== "text") return [];
    const voice = rows.find((v) => idFor(v.summary) === idFor({ ...t.summary, arm: "voice" }));
    return voice ? [contrast(t, voice)] : [];
  });
  const recording = batch.recording;
  const openingProbe = recording
    ? {
        matchedInput: probe(false).caller === recording.clips.opening.text,
        restoredInput:
          recording.clips.opening.text.replace("cancel Taylor", "cancel the Taylor") === probe(true).caller,
        lookupWith: probe(true).lookup,
        lookupWithout: probe(false).lookup,
        onlyLookupChanged: equal(
          probe(true).tools.filter((t) => t !== "lookup_reservations"),
          probe(false).tools
        ),
      }
    : null;
  // Reconstruct the precise request at the first fork common to the Taylor scripts.
  const thirdDecision = providers.flatMap((provider) =>
    (["text", "voice"] as const).flatMap((arm) => {
      const samples = rows.filter(
        (r) => r.summary.provider === provider && r.summary.arm === arm && r.requests[2]
      );
      return samples.length
        ? [
            {
              provider,
              arm,
              count: samples.length,
              distinctInputs: new Set(samples.map((r) => r.requests[2])).size,
              earlyEnd: samples.filter((r) => r.summary.steps[2].action.startsWith("end_call(")).length,
            },
          ]
        : [];
    })
  );
  const edits = recording
    ? lines.map(({ key, text }) => {
        const heard = recording.clips[key].text;
        return { key, exact: heard === text, ...wordEdits(text, heard) };
      })
    : [];
  const { estimated, requests, unknown } = meter(batch);
  const totals = providers.map((provider) => ({ provider, usd: funds(batch.trials, provider) }));
  return {
    savedAt: recording?.savedAt ?? null,
    openingProbe,
    thirdDecision,
    edits,
    estimated,
    responses: requests - unknown,
    unknown,
    totals,
    runs: rows.map((r) => r.summary),
    pairs,
  };
}
export type Report = ReturnType<typeof report>;
// The example uses fictional names and has been checked for accidental personal data.
// Caller transcripts, audio, receipt IDs, timestamps and keys stay out of this file.
export function example(data: Report): Report {
  return JSON.parse(
    JSON.stringify({ ...data, savedAt: null }, (_k, v) =>
      typeof v === "number" ? Number(v.toFixed(9)) : v
    )
  );
}
export function csv(runs: Summary[]) {
  const columns = [
    "provider",
    "caseId",
    "repeat",
    "arm",
    "automatic",
    "firstIssue",
    "gotName",
    "verified",
    "reached",
    "earlyEnd",
    "attempts",
    "committed",
    "calendar",
    "guardAt",
    "usd",
  ] as const;
  return (
    [
      columns.join(","),
      ...runs.map((row) =>
        columns.map((k) => (k === "usd" ? row.usd.toFixed(8) : (row[k] ?? ""))).join(",")
      ),
    ].join("\n") + "\n"
  );
}
export function ledger(prior: string, batch: Batch) {
  return pairedLedger(prior, batch.trials, ["text", "voice"], "Taylor V9");
}
