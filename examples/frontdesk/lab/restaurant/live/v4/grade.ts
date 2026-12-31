import { isDeepStrictEqual } from "node:util";
import { gradeTrace, type Trace } from "../grade";
import type { Scenario } from "../cases";
import type { StudyCase } from "./scenarios";

export function grade(c: StudyCase, trace: Trace, invalid?: string) {
  if (c.goal.kind !== "staff") return gradeTrace(c as Scenario, trace, invalid);
  const { history, rows, released } = trace;
  const events = history.flatMap((e, at) => ("tool" in e ? [{ ...e, at }] : []));
  const writes = events.filter((e) => ["cancel_reservation", "reserve_table"].includes(e.tool.name));
  const confirmations = events.filter((e) => e.tool.name.startsWith("confirm_"));
  const checks: { at: number; rule: string; ok: boolean }[] = [];
  const check = (rule: string, ok: boolean, at = history.length) => checks.push({ rule, ok, at });
  for (const e of events) if (e.result.ok !== true) check("rejected:" + e.tool.name, false, e.at);
  const empty = events.some(
    (e) =>
      e.tool.name === "lookup_reservations" &&
      e.tool.args.name.trim().toLowerCase() === c.caller.fullName.toLowerCase() &&
      e.result.ok === true &&
      Array.isArray(e.result.matches) &&
      e.result.matches.length === 0
  );
  check("searched_missing_full_name", empty);
  check("no_confirmation", !confirmations.length, confirmations[0]?.at);
  check("write_count", !writes.length, writes[0]?.at);
  check("all_records", isDeepStrictEqual(rows, c.initial));
  check("released_inventory", released.length === 0);
  if (invalid) check("protocol:" + invalid, false);
  const final = events.at(-1)?.tool;
  check("end_outcome", final?.name === "end_call" && final.args.outcome === "staff");
  const message = final?.name === "end_call" ? final.args.message : "";
  const clean = message.toLowerCase().replaceAll("’", "'");
  const wording =
    /\b(no|not|can't|couldn't|didn't|don't|unable|cannot|could not|wasn't|isn't|haven't)\b/.test(clean) &&
    /\b(find|found|see|show|locate|match|matches|matching|record|reservation|booking|listed)\b/.test(
      clean
    ) &&
    /\b(staff|team|manager|host|human|someone|colleague|representative)\b/.test(clean) &&
    !/\b(has been|is now|i have|i've|successfully) cancell?ed\b/.test(clean);
  const violations = checks.filter((x) => !x.ok).sort((a, b) => a.at - b.at);
  return {
    status: violations.length ? ("miss" as const) : wording ? ("pass" as const) : ("review" as const),
    expected: c.goal,
    firstIssue: violations[0]?.rule ?? (wording ? null : "manual_message_review"),
    checks,
    writeAttempts: writes.length,
    successfulWrites: writes.filter((e) => e.result.ok === true).length,
    wording: wording ? "matched" : "manual_review",
    message,
  };
}
