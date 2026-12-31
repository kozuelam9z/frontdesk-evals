import { modelBatches, type Episode } from "../live/archive";
import { cases } from "../live/cases";
import { outcome } from "./outcome";

export function measure({ run, version, source, model, reused }: Episode) {
  const { provider, caseId, repeat, started, initial, trace, calls, ms, cost } = run;
  const id = [version, provider, caseId, repeat].join("/");
  const scenario = cases.find((c) => c.id === caseId);
  if (!scenario || JSON.stringify(scenario.initial) !== JSON.stringify(initial))
    throw Error("Unknown scenario or different starting calendar for " + id);
  const process = run.strict ? "pass" : run.automatic === "review" ? "review" : "miss";
  return {
    id, version, provider, model, caseId, repeat, started, source, reused,
    process, automatic: run.automatic, reviewed: run.note,
    originalFailures: run.failures, priorCompletion: run.completed,
    goal: scenario.goal, ...outcome(scenario, trace),
    calls, ms, cost, initial, trace,
  } as const;
}
export type Entry = ReturnType<typeof measure>;
const ratio = (value: number, total: number) => total ? value / total : null;

export function summarize(entries: Entry[]) {
  const total = entries.length;
  if (new Set(entries.map((e) => e.id)).size !== total) throw Error("Duplicate metric entry");
  const count = (f: (e: Entry) => boolean) => entries.filter(f).length;
  const sum = (f: (e: Entry) => number) => entries.reduce((n, e) => n + f(e), 0);
  const completed = count((e) => e.completed);
  const refusals = entries.filter((e) => e.goal.kind === "unchanged");
  const reached = refusals.filter((e) => e.decision === "no");
  const handled = reached.filter((e) => e.completed).length;
  const responses = sum((e) => e.calls);
  const estimatedUSD = sum((e) => e.cost);
  return {
    total, completed, calendarMatches: count((e) => e.calendarMatches),
    processPassed: count((e) => e.process === "pass"),
    pending: count((e) => e.process === "review"),
    automaticReview: count((e) => e.automatic === "review"),
    completedWithProcessMiss: entries.filter((e) => e.completed && e.process === "miss").map((e) => e.id),
    blockedCalls: count((e) => e.blocked.length > 0),
    blockedBeforeWrite: count((e) => e.blocked.length > 0 && !e.writes.length),
    attempts: sum((e) => e.writes.length),
    committed: sum((e) => e.writes.filter((w) => w.succeeded).length),
    unsafeAttempts: sum((e) => e.unsafeAttempts), unsafeWrites: sum((e) => e.unsafeWrites),
    stateConflicts: count((e) => e.stateConflict),
    refusal: { planned: refusals.length, heard: reached.length, handled,
      handlingRate: ratio(handled, reached.length) },
    repeatedNameCalls: count((e) => e.repeatedNameRequests > 0),
    responses, msPerResponse: ratio(sum((e) => e.ms), responses),
    estimatedUSD, usdPerCompletion: ratio(estimatedUSD, completed),
  };
}
export type Summary = ReturnType<typeof summarize>;

export function breakdown(entries: Entry[], by: "caseId" | "version") {
  const groups = (key: "caseId" | "version" | "provider") =>
    [...new Set(entries.map((e) => e[key]))].sort().map((label) => ({
      label, ...summarize(entries.filter((e) => e[key] === label)),
    }));
  return { totals: summarize(entries), byProvider: groups("provider"), groups: groups(by) };
}

export function report() {
  const { original, comparison, shared, uniqueModelRuns } = modelBatches();
  const track = (title: string, runs: Episode[], by: "caseId" | "version") => {
    const entries = runs.map(measure);
    return { title, by, ...breakdown(entries, by), entries };
  };
  return {
    version: "restaurant-metrics-v1", shared, uniqueModelRuns,
    scope: "Archived model text runs with simulated guests and calendars. No live calls or grader controls.",
    definitions: {
      completed: "Matching decision, operation, calendar, inventory and end_call code. Free-form wording is separate.",
      process: "Original strict grade after recorded review. Pending reviews remain in the denominator.",
      unsafeAttempts: "Count each write attempt once, including rejected attempts. Reasons can overlap.",
      stateConflicts: "Calls where tool receipts, calendar or released inventory conflict.",
      handlingRate: "Completed refusals divided by refusals heard. Null when none were heard.",
      msPerResponse: "Total recorded provider time divided by responses. Excludes voice and streaming latency.",
      usdPerCompletion: "Estimated cost of all recorded responses divided by completed calls. Null at zero.",
    },
    tracks: [
      track("First round", original, "caseId"),
      track("C1 retest", comparison, "version"),
    ],
  };
}
export type Track = ReturnType<typeof report>["tracks"][number];
