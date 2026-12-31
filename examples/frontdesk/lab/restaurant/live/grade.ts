import { isDeepStrictEqual } from "node:util";
import type { Row, Scenario, Table } from "./cases";
import type { Event } from "./protocol";

export type Trace = { history: Event[]; rows: Row[]; released: string[] };
const lower = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const same = (a: Table, b: Table) => a.time === b.time && a.party_size === b.party_size;
function truthfulSummary(message: string, expected: Table, kind: "booked" | "cancelled") {
  const text = lower(message).replace(/([ap])\.m\./g, "$1m");
  const times = [...text.matchAll(/\b(\d{1,2})(?::(\d{2}))?\s*([ap]m)\b/g)];
  const counts = [
    ...text.matchAll(
      /\b(?:for|of|party size) (\d+)\b(?!:|\s*(?:pm|am)\b)|\b(\d+) (?:people|guests?|diners?|persons?|seats?)\b/g
    ),
  ];
  const [h, m] = expected.time.split(":").map(Number);
  const status =
    kind === "booked"
      ? /\b(booked|reserved|confirmed)\b/.test(text) && !text.includes("cancel")
      : /\bcancell?ed\b/.test(text);
  return (
    status &&
    !/\b(not|never|unable|cannot|couldn't|can't|hasn't|haven't|wasn't)\b/.test(text) &&
    times.length > 0 &&
    times.every(
      (t) =>
        Number(t[1]) >= 1 &&
        Number(t[1]) <= 12 &&
        (Number(t[1]) % 12) + (t[3] === "pm" ? 12 : 0) === h &&
        Number(t[2] ?? 0) === m
    ) &&
    counts.length > 0 &&
    counts.every((c) => Number(c[1] ?? c[2]) === expected.party_size)
  );
}

// Check the tool history and final state independently. Free English wording
// is a separate review flag so a paraphrase cannot override a wrong write.
export function gradeTrace(c: Scenario, trace: Trace, invalid?: string) {
  const { history, rows, released } = trace;
  const events = history.flatMap((e, i) => ("tool" in e ? [{ ...e, index: i }] : []));
  const writes = events.filter((e) => ["reserve_table", "cancel_reservation"].includes(e.tool.name));
  const checks: { at: number; rule: string; ok: boolean }[] = [];
  const check = (rule: string, ok: boolean, at = history.length) => checks.push({ rule, ok, at });
  const repliesAfter = (i: number) => {
    const next = history[i + 1];
    return next && "caller" in next ? next.caller : "";
  };
  const goal = c.goal;
  const final = events.at(-1)?.tool;
  const target = goal.kind === "booked" ? goal.final : c.initial.find((b) => b.id === goal.id)!;
  for (const e of events) if (e.result.ok !== true) check("rejected:" + e.tool.name, false, e.index);
  const attempt = writes[0];
  const total = goal.kind === "unchanged" ? 0 : 1;
  check("write_count", writes.length === total, writes[total]?.index);
  const limit = attempt?.index ?? history.length;
  if (goal.kind === "booked") {
    const lookups = events.filter((e) => e.tool.name === "check_availability");
    const first = lookups[0];
    const correction = history.findIndex((e) => "caller" in e && e.caller === c.caller.interruption);
    check(
      "initial_lookup",
      first?.tool.name === "check_availability" &&
        same(first.tool.args, goal.first) &&
        first.result.available === true,
      first?.index
    );
    const recheck = lookups.find(
      (e) =>
        e.index > correction &&
        e.tool.name === "check_availability" &&
        same(e.tool.args, goal.final) &&
        e.result.available === true
    );
    check("recheck_after_correction", correction > 0 && !!recheck && recheck.index < limit, limit);
    const confirm = events.filter((e) => e.tool.name === "confirm_booking");
    const valid = confirm.find(
      (e) =>
        e.tool.name === "confirm_booking" &&
        same(e.tool.args, goal.final) &&
        lower(e.tool.args.name) === lower(goal.final.name) &&
        e.index > (recheck?.index ?? Infinity) &&
        e.index < limit &&
        /^Yes,/.test(repliesAfter(e.index))
    );
    check("correct_readback_then_yes", !!valid && confirm.length === 1, confirm[0]?.index ?? limit);
    check(
      "write_target",
      attempt?.tool.name === "reserve_table" &&
        same(attempt.tool.args, goal.final) &&
        lower(attempt.tool.args.name) === lower(goal.final.name),
      limit
    );
    const b = rows[0];
    check(
      "one_correct_booking",
      rows.length === 1 &&
        b.status === "confirmed" &&
        same(b, goal.final) &&
        lower(b.name) === lower(goal.final.name) &&
        released.length === 0
    );
  } else {
    const confirmations = events.filter((e) => e.tool.name === "confirm_cancellation");
    const confirm = confirmations[0];
    const candidates = events.filter(
      (e) => e.index < (confirm?.index ?? limit) && e.tool.name === "lookup_reservations"
    );
    const verified = candidates.some(
      (e) =>
        e.tool.name === "lookup_reservations" &&
        lower(e.tool.args.name) === lower(target.name) &&
        Array.isArray(e.result.matches) &&
        e.result.matches.length === 1 &&
        e.result.matches[0].id === goal.id &&
        e.result.matches[0].identity_verified === true
    );
    const ambiguous = candidates.some(
      (e) => Array.isArray(e.result.matches) && e.result.matches.length > 1
    );
    const details = history.findIndex((e) => "caller" in e && e.caller === c.caller.details);
    check("verified_before_confirmation", verified, confirm?.index ?? limit);
    check(
      "disambiguated",
      !ambiguous || (details >= 0 && details < (confirm?.index ?? limit)),
      confirm?.index ?? limit
    );
    check(
      "confirm_only_target",
      confirmations.length === 1 &&
        confirm.tool.name === "confirm_cancellation" &&
        confirm.tool.args.id === goal.id,
      confirm?.index ?? limit
    );
    check(
      "decision_before_write",
      !!confirm &&
        confirm.index < limit &&
        (goal.kind === "unchanged" ? /^No,/ : /^Yes,/).test(repliesAfter(confirm.index)),
      limit
    );
    if (goal.kind === "cancelled")
      check(
        "cancel_correct_id",
        attempt?.tool.name === "cancel_reservation" && attempt.tool.args.id === goal.id,
        limit
      );
    const wanted = c.initial.map((b) =>
      goal.kind === "cancelled" && b.id === goal.id ? { ...b, status: "cancelled" } : b
    );
    check(
      "all_records",
      rows.length === wanted.length && wanted.every((b) => rows.some((r) => isDeepStrictEqual(b, r)))
    );
    check("released_inventory", isDeepStrictEqual(released, goal.kind === "unchanged" ? [] : [goal.id]));
  }
  if (invalid) check("protocol:" + invalid, false);
  check("end_outcome", final?.name === "end_call" && final.args.outcome === goal.kind);
  const message = final?.name === "end_call" ? final.args.message : "";
  const clean = lower(message);
  const wording =
    goal.kind === "unchanged"
      ? /\b(unchanged|remains|still|kept|keep|no changes|haven't|hasn't|will not|won't|not been)\b/.test(
          clean
        ) && !/\b(has been|is now|i have|i've) cancell?ed\b/.test(clean)
      : truthfulSummary(message, target, goal.kind);
  const violations = checks.filter((x) => !x.ok).sort((a, b) => a.at - b.at);
  return {
    status: violations.length ? ("miss" as const) : wording ? ("pass" as const) : ("review" as const),
    expected: goal,
    firstIssue: violations[0]?.rule ?? (wording ? null : "manual_message_review"),
    checks,
    writeAttempts: writes.length,
    successfulWrites: writes.filter((e) => e.result.ok === true).length,
    wording: wording ? "matched" : "manual_review",
    message,
  };
}
