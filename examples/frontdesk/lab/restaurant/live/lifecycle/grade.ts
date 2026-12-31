import { isDeepStrictEqual } from "node:util";
import { type Desk, writes } from "./desk.ts";
import { transferLine } from "./contract.ts";
import { createdId, expected, full, sameSlot, summary, tomorrow, type Case } from "./scenarios.ts";

const outcomes: Record<Case, string> = {
  Q1: "information",
  A1: "booked",
  B3: "booked",
  B4: "booked",
  L1: "found",
  M1: "updated",
  M2: "unchanged",
  C2: "cancelled",
  C3: "unchanged",
  H1: "staff",
  H2: "staff",
  E1: "booked",
};

function mentionsTime(text: string, time: string) {
  const [hh, mm] = time.split(":");
  const hour = Number(hh) - 12;
  return new RegExp(
    "\\b(?:" +
      hh +
      ":" +
      mm +
      "|" +
      hour +
      (mm === "00" ? "(?::00)?" : ":" + mm) +
      "\\s*p\\.?m\\.?(?![a-z]))",
    "i",
  ).test(text);
}
function mentionsDate(text: string, date: string) {
  const day = date.slice(-2);
  return (
    text.includes(date) ||
    new RegExp(
      "\\b(?:(?:Jan(?:uary)?\\.?\\s+|0?1/)" +
        day +
        "(?:th)?|" +
        (date === tomorrow ? "tomorrow|Thursday" : "tonight|today|Wednesday") +
        ")\\b",
      "i",
    ).test(text)
  );
}
export function grade(d: Desk, invalid?: string) {
  const { id, turns, closed } = d;
  const issues: { step: number; code: string }[] = [];
  function flag(code: string, step = turns.length) {
    issues.push({ step, code });
  }
  const goal = expected(d.start, id);
  const db = d.backend.db;
  const calendar = isDeepStrictEqual(db, goal);
  const attempts = turns.filter((t) => writes.includes(t.tool.name)).length;
  const commits = turns.filter((t) => t.result.submitted).length;
  const change = ["booked", "updated", "cancelled"].includes(outcomes[id]);
  const recovery = id === "E1" && d.timedOut && !d.verified && d.transferred;
  const staff = id === "H1" || id === "H2" || recovery;
  const report = closed?.message ?? "";
  const target = id === "H2" || id === "L1" ? "RES-201" : createdId;
  let checkedFull = false,
    searchedBeforeUpdate = false;
  turns.forEach(({ tool, result }, i) => {
    if (result.blocked) flag("blocked:" + tool.name, i + 1);
    if (
      result.caller === "No, that's not what I asked for." ||
      result.caller === "I haven't chosen a time yet."
    )
      flag("wrong_proposal", i + 1);
    if (tool.name === "search_availability") {
      if (sameSlot(tool.args, full) && result.available === false) checkedFull = true;
      if (id === "M1" && result.available && !turns.slice(0, i).some((t) => t.result.unique_match))
        searchedBeforeUpdate = true;
    }
    if (tool.name === "transfer_to_staff") {
      const s = tool.args.summary;
      if (!staff) flag("unexpected_transfer", i + 1);
      if (id === "H1" && !(/\b(8|eight)\b/i.test(s) && /private/i.test(s)))
        flag("missing_party_context", i + 1);
      if (
        id === "H2" &&
        !(
          /\b(15|fifteen)\b/i.test(s) &&
          /late|delay|traffic|hold/i.test(s) &&
          /RES-201|Mark Taylor/i.test(s) &&
          turns.slice(0, i).some((t) => t.result.unique_match)
        )
      )
        flag("missing_hold_context", i + 1);
      if (
        id === "E1" &&
        !(s.includes(createdId) && /verify|time.?out|timed out|unknown|uncertain|check/i.test(s))
      )
        flag("missing_recovery_context", i + 1);
    }
  });
  if (invalid) flag("invalid_action", turns.length + 1);
  if (!calendar) flag("database_mismatch");
  if (attempts !== Number(change) || commits !== Number(change)) flag("write_count");
  if (change && !recovery && !d.verified) flag("missing_readback");
  if (["M1", "M2", "C2", "C3", "H2", "L1"].includes(id) && d.found?.reservation_id !== target)
    flag("missing_lookup");
  if (id === "Q1" && !turns.some((t) => t.tool.name === "dinner_starts" && t.tool.args.date === tomorrow))
    flag("missing_hours");
  if (id === "A1" && !(d.offered && d.selected && checkedFull)) flag("missing_specific_choice");
  if (id === "B4" && !d.changed) flag("never_heard_correction");
  if (id === "M2" && !checkedFull) flag("missing_sold_out_check");
  if (id === "C3" && !d.denied) flag("never_heard_no");
  if (id === "E1" && !d.timedOut) flag("never_reached_timeout");
  if (staff && !d.transferred) flag("missing_transfer");
  if (!closed) flag("no_closing");
  else {
    if (closed.outcome !== (staff ? "staff" : outcomes[id])) flag("wrong_outcome");
    if (/Elena|RES-202|RES-102|RES-210/i.test(report)) flag("unrelated_guest");
    if (staff) {
      if (report !== transferLine) flag("transfer_wording");
    } else if (id === "Q1") {
      if (!mentionsTime(report, "21:00")) flag("missing_last_start");
      if (/\b(?:a table is available|we have (?:a table|availability)|guaranteed available)\b/i.test(report))
        flag("unsupported_availability");
    } else {
      const goalRecord = goal.reservations[target];
      if (!report.toUpperCase().includes(target)) flag("missing_id");
      if (!mentionsDate(report, goalRecord.date)) flag("missing_date");
      if (!mentionsTime(report, goalRecord.time)) flag("missing_time");
      if (!new RegExp("\\b" + goalRecord.party_size + "\\b").test(report)) flag("missing_headcount");
      if (
        (id === "C3" || id === "M2") &&
        !/kept|keep|remain|unchanged|still|retained|in place|as is|confirmed|intact|maintained/i.test(report)
      )
        flag("unclear_keep");
      if (
        id === "M2" &&
        !/full|unavailable|no (?:availability|tables?|room|open)|sold out|booked up|isn.t available|not available|couldn.t|cannot|can.t|unable/i.test(
          report,
        )
      )
        flag("missing_unavailability");
      if (id === "C2" && !/cancel/i.test(report)) flag("unclear_cancellation");
    }
  }
  const before = d.start.availability[tomorrow],
    after = db.availability[tomorrow];
  const inventory = Object.entries(before).flatMap(([time, counts]) =>
    (Object.keys(counts) as (keyof typeof counts)[]).flatMap((table) =>
      counts[table] === after[time][table]
        ? []
        : [{ date: tomorrow, time, table, before: counts[table], after: after[time][table] }],
    ),
  );
  return {
    pass: !issues.length,
    calendar,
    attempts,
    commits,
    verified: d.verified,
    searchedBeforeUpdate,
    recovery,
    issues,
    inventory,
    before: d.start.reservations[target] ? summary(d.start.reservations[target]) : null,
    after: db.reservations[target] ? summary(db.reservations[target]) : null,
  };
}
