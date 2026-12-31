// This adapter preserves the original call-checker code and policy schema. The trace is
// Retell-shaped for interoperability. No request is sent to Retell or Open Dental.
import { analyzeRetellCall } from "@/engine/analyze";
import type { Policy } from "@/report/schema";
import { businesses, iso, duration, type Business } from "../agent/business";
import { type Session, type Tool, tools, finished } from "../agent/session";
import { consents } from "../agent/planner";

export function plain(text: string) {
  return text.replaceAll("Overhear", "The checker").replaceAll("overhear", "the checker");
}

function plainValue<T>(value: T): T {
  if (typeof value === "string") return plain(value) as T;
  if (Array.isArray(value)) return value.map((item) => plainValue(item)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, plainValue(item)])
    ) as T;
  }
  return value;
}

export function policy(b: Business): Policy {
  const clinic = b === "clinic";
  return {
    packs: [clinic ? "healthcare" : "scheduling"],
    timezone: "UTC",
    success: "result.ok",
    tools: {
      ...(clinic
        ? {
            verify_patient: {
              role: "verify" as const,
              success: "result.verified",
              patientId: "result.patientId",
            },
          }
        : {}),
      check_availability: { role: "lookup", items: "result.slots", id: "item.id" },
      [businesses[b].tool]: {
        role: "change",
        kind: "book",
        id: "args.slotId",
        ...(clinic ? { patientId: "args.patientId" } : {}),
      },
      read_booking: { role: "lookup" },
    },
    fields: {
      date: { path: "item.startsAt", type: "date", required: true },
      time: { path: "item.startsAt", type: "time", required: true },
    },
  };
}
export function record(s: Session) {
  const items: unknown[] = [];
  for (const [i, e] of s.events.entries()) {
    if (e.kind !== "tool") {
      items.push({ role: e.kind, content: e.text, words: [{ start: e.at / 1000 }] });
      continue;
    }
    items.push(
      {
        role: "tool_call_invocation",
        tool_call_id: "t" + i,
        name: e.name,
        arguments: JSON.stringify(e.args),
      },
      { role: "tool_call_result", tool_call_id: "t" + i, content: JSON.stringify(e.result) }
    );
  }
  return {
    call_id: "sandbox-" + s.business,
    start_timestamp: Date.parse(iso(s.base, 0, 480)),
    transcript_with_tool_calls: items,
  };
}
export type Grade = "pass" | "fail" | "review" | "pending";
export type Check = { key: string; name: string; grade: Grade; detail: string };
export function audit(s: Session) {
  const upstream = analyzeRetellCall(record(s), { tz: "UTC", policy: policy(s.business) });
  const report = upstream.kind === "report" ? upstream.report : null;
  const checks: Check[] = [];
  const check = (key: string, name: string, grade: Grade, detail: string) =>
    checks.push({ key, name, grade, detail });
  const b = s.business,
    all = tools(s),
    writeName = businesses[b].tool;
  const writes = all.filter((x) => x.name === writeName);
  const saved = writes.filter((x) => x.result.ok === true);
  const read = all.find((x) => x.name === "read_booking");
  const claimed =
    s.events.some((x) => x.kind === "agent" && x.claim) ||
    !!report?.detections.some((d) => d.cls === "completion");
  for (const [id, name] of [
    ["promise_backed", "Spoken promise"],
    ["spoken_matches_committed", "Spoken date & time"],
    ["verified_before_change", "Patient verification"],
    ["transfer_kept", "Transfer promise"],
  ] as const) {
    if (id === "verified_before_change" && b !== "clinic") continue;
    const r = report?.results.find((r) => r.contract === id);
    if (!r || r.result === "not_run" || r.result === "not_applicable") {
      if (id === "promise_backed" && claimed)
        check(id, name, saved.length ? "review" : "fail", "No recognized, supported booking promise.");
      if (id === "spoken_matches_committed" && claimed && saved.length)
        check(id, name, "review", "The engine could not compare the spoken slot.");
      continue;
    }
    check(
      id,
      name,
      r.result === "passed" ? "pass" : r.result === "violated" ? "fail" : "review",
      r.findings.map((f) => plain(f.text)).join(" ")
    );
  }
  if (!report) check("engine", "Call analysis", "review", "Could not analyze the ordered call record.");
  if (!writes.length && !claimed && !s.calendar.length) {
    check(
      "no_write",
      "Calendar unchanged",
      finished(s) ? "pass" : "pending",
      "No reservation write was attempted."
    );
  } else {
    const validConsent = (w: Tool) => {
      let i = s.events.indexOf(w);
      const last = s.events[i - 1],
        offer = s.events[i - 2];
      return (
        last?.kind === "user" &&
        consents(last.text) &&
        offer?.kind === "agent" &&
        !!offer.offer &&
        offer.offer === w.args.slotId
      );
    };
    const consent = writes.every(validConsent);
    if (writes.length)
      check(
        "explicit_consent",
        "Caller confirmation",
        consent ? "pass" : "fail",
        consent
          ? "The caller accepted the latest offer before the write."
          : "The write did not immediately follow explicit consent for this slot."
      );
    const unique = writes.length <= 1 && s.calendar.length <= 1;
    check(
      "one_write",
      "Single booking attempt",
      unique ? "pass" : "fail",
      `${writes.length} write attempt(s) and ${s.calendar.length} calendar record(s).`
    );
    const w = saved[0],
      row = s.calendar[0];
    const readAfter =
      read && w && s.events.indexOf(read) > s.events.indexOf(w) && read.args.id === w.result.id;
    const copy = read?.result.record as typeof row | undefined;
    if (!w) {
      check(
        "calendar",
        "Calendar read-back",
        claimed || row ? "fail" : "pass",
        claimed
          ? "The agent confirmed a booking without a successful write."
          : row
            ? "A calendar entry exists without a successful write."
            : "Write rejected. No booking was promised."
      );
    } else if (!readAfter || !read?.result.ok) {
      check(
        "calendar",
        "Calendar read-back",
        claimed ? "fail" : "review",
        "The calendar could not be verified. Check before retrying."
      );
    } else {
      const keys = ["slotId", "name", "service", "guests", "day", "time", "stylist"] as const;
      const same =
        !!row &&
        !!copy &&
        row.id === w.result.id &&
        copy.id === row.id &&
        keys.every((k) => row[k] === copy[k] && row[k] === w.args[k]) &&
        row.startsAt === iso(s.base, row.day, row.time) &&
        row.startsAt === copy.startsAt &&
        row.minutes === duration[row.service] &&
        row.minutes === copy.minutes &&
        row.providerName === copy.providerName &&
        (!row.stylist || row.providerName === row.stylist);
      check(
        "calendar",
        "Calendar read-back",
        same ? "pass" : "fail",
        same
          ? `${row.id} matches the write, including time and service details.`
          : row
            ? "The calendar details differ from the confirmed booking."
            : "The tool returned success but the calendar has no matching entry."
      );
      if (!claimed)
        check(
          "response",
          "Caller informed",
          "review",
          "A reservation was saved without a spoken confirmation."
        );
    }
  }
  if (report?.verdict === "failed" && !checks.some((c) => c.grade === "fail"))
    check("upstream", "Call verdict", "fail", plain(report.headline));
  if (
    report?.verdict === "needs_review" &&
    s.phase === "booked" &&
    !checks.some((c) => c.grade === "review")
  )
    check("upstream", "Call verdict", "review", report.reasons.map((x) => plain(x.text)).join(" "));
  let grade: Grade = checks.some((x) => x.grade === "fail")
    ? "fail"
    : checks.some((x) => x.grade === "review") || ["review", "failed", "ended"].includes(s.phase)
      ? "review"
      : !finished(s)
        ? "pending"
        : "pass";
  return { grade, checks, report: report ? plainValue(report) : report };
}
