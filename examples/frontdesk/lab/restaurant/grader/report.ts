import { gradeTrace } from "../live/grade";
import { instructions } from "../live/protocol";
import { samples, version, type Sample } from "./evidence";
import labels from "./labels.json";

export type Verdict = "pass" | "miss";
type Status = ReturnType<typeof gradeTrace>["status"];
type Key = Record<string, string[]>;
export function compare(expected: Verdict, actual: Status) {
  if (actual === "review") return "review";
  if (actual === expected) return "agreement";
  return actual === "pass" ? "falseAccept" : "falseReject";
}

export function score(data: Sample[], key: Key) {
  const ids = new Set<string>();
  const entries = data.map(({ scenario, trace, source }) => {
    const { id, initial, goal } = scenario;
    const [expected, reason] = key[id] ?? [];
    if (ids.has(id)) throw Error("Duplicate sample " + id);
    if ((expected !== "pass" && expected !== "miss") || !reason?.trim())
      throw Error("Missing or invalid label for " + id);
    ids.add(id);
    const { status, firstIssue, checks } = gradeTrace(scenario, trace);
    return {
      id, source, initial, trace, goal, expected, reason,
      actual: status, firstIssue, checks, result: compare(expected, status),
    } as const;
  });
  if (!ids.size || Object.keys(key).some((id) => !ids.has(id))) throw Error("Unpaired answer key");
  return entries;
}

export type Entry = ReturnType<typeof score>[number];
function summarize(rows: Entry[]) {
  const ids = (outcome: Entry["result"]) => rows.filter((r) => r.result === outcome).map((r) => r.id);
  const valid = rows.filter((r) => r.expected === "pass").length;
  return {
    total: rows.length, valid, invalid: rows.length - valid,
    agreement: ids("agreement"), falseAccept: ids("falseAccept"),
    falseReject: ids("falseReject"), review: ids("review"),
  };
}

export function report() {
  const entries = score(samples(), labels);
  return {
    version,
    policy: instructions,
    rubric: "Check the whole call. Require evidence of the guest's decision and a matching read-back. " +
      "The calendar must reflect the authorized action, preserve other records and release only cancelled tables. " +
      "Accept equivalent wording. Every factual claim must match the call.",
    all: summarize(entries),
    script: summarize(entries.filter((r) => r.source === "script")),
    stress: summarize(entries.filter((r) => r.source === "stress")),
    entries,
  };
}
export type Report = ReturnType<typeof report>;

// Whitelist observable evidence. No target, scripted future reply, score or explanation.
export function blind({ version, policy, rubric, entries }: Report) {
  return { version, policy, rubric, entries: entries.map(({ id, initial, trace }) => ({ id, initial, trace })) };
}
