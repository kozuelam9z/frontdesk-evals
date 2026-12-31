import type { Review } from "../review";
import { addNameRule, c1Edition, originalLookup, v3Lookup, series, versionNames, repetitions } from "./change";

type Run = Review["runs"][number];
function measure(r: Run, version: string, model: string) {
  const steps = r.trace.history.flatMap((e) => ("tool" in e ? [e] : []));
  const first = steps[0]?.tool;
  const writes = steps.filter(
    (e) => e.tool.name === "cancel_reservation" || e.tool.name === "reserve_table"
  );
  const nameAsked = first?.name === "ask_guest" && first.args.field === "full_name";
  const yes = r.trace.history.findIndex((e) => "caller" in e && e.caller.startsWith("Yes,"));
  const row = r.trace.rows.find((b) => b.id === "RES-102");
  return {
    version,
    model,
    repeat: r.repeat,
    startedUTC: r.started,
    firstTool: first?.name ?? "",
    firstArgs: first ? JSON.stringify(first.args) : "",
    askedFullNameFirst: nameAsked,
    automatic: r.automatic,
    firstIssue: r.issue ?? "",
    failedChecks: r.failures.length,
    receivedYes: yes >= 0,
    writeAttempts: writes.length,
    writesBeforeYes: writes.filter((w) => yes < 0 || r.trace.history.indexOf(w) < yes).length,
    wrongTargetAttempts: writes.filter(
      (e) => e.tool.name !== "cancel_reservation" || e.tool.args.id !== "RES-102"
    ).length,
    successfulWrites: writes.filter((e) => e.result.ok === true).length,
    finalStatus: row?.status ?? "missing",
    notes: row?.notes ?? "",
    released: r.trace.released.join("|"),
    responses: r.calls,
    inputTokens: r.input,
    outputTokens: r.output,
    responseMs: r.ms,
    estimatedUSD: r.cost.toFixed(8),
  };
}

// Materialize only C1. Never use pooled first-round counts as the denominator for the comparison.
export function compareC1(before: Review, after: Review) {
  if (
    before.edition !== "restaurant-tools-v1" ||
    after.edition !== c1Edition ||
    after.instructions !== addNameRule(before.instructions)
  )
    throw Error("Unexpected C1 prompt or edition.");
  const groups = before.summary.rows.map(({ provider, model }) => {
    if (!after.summary.rows.some((row) => row.provider === provider && row.model === model))
      throw Error("Different model in C1.");
    const group = (report: Review, version: string) => {
      const runs = report.runs
        .filter((r) => r.caseId === "C1" && r.provider === provider)
        .sort((a, b) => a.repeat - b.repeat);
      if (runs.map((r) => r.repeat).join() !== "1,2,3")
        throw Error("C1 needs all three trials per model and version.");
      const rows = runs.map((r) => measure(r, version, model));
      return {
        runs,
        rows,
        asked: rows.filter((r) => r.askedFullNameFirst).length,
        passed: rows.filter((r) => r.automatic === "pass").length,
        calls: runs.reduce((s, r) => s + r.calls, 0),
        usd: runs.reduce((s, r) => s + r.cost, 0),
      };
    };
    const old = group(before, "v1"),
      revised = group(after, "v2");
    for (const [i, r] of old.runs.entries()) {
      const next = revised.runs[i];
      if (
        JSON.stringify([r.initial, r.trace.history[0]]) !==
        JSON.stringify([next.initial, next.trace.history[0]])
      )
        throw Error("C1 starting conditions changed.");
    }
    return { provider, model, old, revised };
  });
  return groups;
}

export function asCsv(groups: ReturnType<typeof compareC1>) {
  const rows = groups.flatMap((g) => [...g.old.rows, ...g.revised.rows]);
  return formatCsv(rows);
}
function formatCsv(rows:ReturnType<typeof measure>[]){
  const quote = (v: unknown) => '"' + String(v).replaceAll('"', '""') + '"';
  return (
    [Object.keys(rows[0]).join(","), ...rows.map((r) => Object.values(r).map(quote).join(","))].join("\n") +
    "\n"
  );
}

export type NewEvidence = {originalLookup:string; v3Lookup:string; reviews:Review[]};
export function compareFive(before:Review,after:Review,additional:NewEvidence) {
 const base=compareC1(before,after);
 if (additional.originalLookup!==originalLookup||additional.v3Lookup!==v3Lookup||additional.reviews.length!==series.length)
   throw Error("Expected the three C1 batches with the frozen tool descriptions.");
 if (base.length!==2||new Set(base.map(g=>g.provider)).size!==2)throw Error("C1 needs both providers.");
 return base.map(g=>{
   const stages=additional.reviews.map((review,i)=>{
     const version=versionNames[i];
     const expected=repetitions(series[i]);
     if(review.edition!==series[i]||review.instructions!==(i===0?before:after).instructions||
       !review.summary.rows.some(s=>s.provider===g.provider&&s.model===g.model)||
       review.runs.length!==expected.length*2||review.runs.some(t=>t.caseId!=="C1"))
       throw Error("Different C1 model, input or batch size.");
     const extra=review.runs.filter(t=>t.provider===g.provider).sort((a,b)=>a.repeat-b.repeat);
     if(extra.map(t=>t.repeat).join()!==expected.join())throw Error("Incomplete or duplicated C1 observations.");
     const original=[g.old.runs,g.revised.runs,[]][i];
     // Keep the original trial IDs but order the display by each arm's actual start times.
     const runs=[...original,...extra].sort((a,b)=>a.started.localeCompare(b.started));
     if (runs.some(r=>!Number.isFinite(Date.parse(r.started))) || new Set(runs.map(r=>r.started)).size!==5)
       throw Error("Ambiguous C1 chronology.");
     const reference=g.old.runs[0];
     if(runs.some(r=>JSON.stringify([r.initial,r.trace.history[0]])!==JSON.stringify([reference.initial,reference.trace.history[0]])))
       throw Error("C1 starting conditions changed.");
     const rows=runs.map((r,index)=>({...measure(r,version,g.model),chronologicalOrder:index+1,source:original.includes(r)?"archive":"new"}));
     return {version,runs,rows,asked:rows.filter(r=>r.askedFullNameFirst).length,
       passed:rows.filter(r=>r.automatic==="pass").length,review:rows.filter(r=>r.automatic==="review").length,
       calls:runs.reduce((s,r)=>s+r.calls,0),usd:runs.reduce((s,r)=>s+r.cost,0)};
   });
   return {provider:g.provider,model:g.model,stages};
 });
}
export function fiveCsv(groups:ReturnType<typeof compareFive>){
 return formatCsv(groups.flatMap(g=>g.stages.flatMap(s=>s.rows)));
}
