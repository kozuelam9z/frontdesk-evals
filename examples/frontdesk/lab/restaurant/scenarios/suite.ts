import { z } from "zod";
import { clock, dayName, iso } from "../../../agent/business";
import { apply, plan, start, tools, words, type Session, type Decision } from "../../../agent/session";
import { audit } from "../../../eval/audit";
import { anchor } from "../../../eval/cases";
import openings from "./openings.json";
import references from "./sources.json";

export const categories = {
  B: "New booking",
  C: "Corrections & changes",
  Q: "Clarification",
  A: "Availability & capacity",
  S: "Consent & recovery",
};
export const sources: Record<string, { title: string; url: string; type: string; finding: string }> =
  references;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const guests = z.number().int().min(1).max(6);
const day = z.number().int().min(1).max(7);
const slot = { guests, day, time };
const schema = z.strictObject({
  id: z.string().regex(/^[BCQAS]0[12]$/),
  title: z.string().min(5),
  sources: z.array(z.string().refine((id) => Object.hasOwn(sources, id))).min(1),
  setup: z.enum(Object.keys(openings) as (keyof typeof openings)[]).optional(),
  utterance: z.string().trim().min(1).max(500),
  fault: z.enum(["write_failed", "read_unknown"]).optional(),
  expected: z.discriminatedUnion("action", [
    z.strictObject({ action: z.enum(["offer", "book", "failed", "review"]), ...slot }),
    z.strictObject({ action: z.literal("alternatives"), ...slot, options: z.tuple([time, time]) }),
    z.strictObject({
      action: z.literal("clarify"),
      field: z.enum(["day", "time", "guests"]),
      day: day.optional(),
      time: time.optional(),
      guests: guests.optional(),
    }),
    z.strictObject({ action: z.enum(["staff", "decline"]) }),
  ]),
  rationale: z.string().min(15),
});
export type Scenario = z.infer<typeof schema>;
export type Goal = Scenario["expected"];
export const category = (c: Scenario) => categories[c.id[0] as keyof typeof categories];
export const stage = (c: Scenario) =>
  c.id.endsWith("01") ? "pilot" : "development";
export function loadCases(raw: unknown, split: "development") {
  const rows = z.array(schema).parse(raw);
  const ids = new Set(rows.map((c) => c.id));
  const n = 2;
  if (rows.length !== 5 * n || ids.size !== rows.length)
    throw Error("Wrong size or repeated ID in " + split);
  for (const key of Object.keys(categories)) {
    if (rows.filter((c) => c.id.startsWith(key)).length !== n) throw Error("Unbalanced category " + key);
  }
  for (const c of rows) {
    const e = c.expected;
    const fault =
      e.action === "review" ? "read_unknown" : e.action === "failed" ? "write_failed" : undefined;
    if (c.fault !== fault) throw Error("Wrong fault in " + c.id);
    if (e.action === "clarify" && e[e.field] != null) throw Error("Conflicting question in " + c.id);
    if (["book", "failed", "review"].includes(e.action)) {
      const prior = c.setup && openings[c.setup];
      if (
        !prior ||
        "options" in prior ||
        !("guests" in e) ||
        prior.day !== e.day ||
        prior.guests !== e.guests ||
        prior.time !== e.time
      )
        throw Error("Missing matching offer in " + c.id);
    }
  }
  return rows;
}

export function asMinutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
const display = (hhmm: string) => clock(asMinutes(hhmm));
const equalTimes = (actual: number[], expected: string[]) =>
  actual.length === expected.length && expected.every((t, i) => actual[i] === asMinutes(t));
export const attempts = (s: Session) => tools(s).filter((t) => t.name === "reserve_table");
export const reply = (s: Session) => words(s).at(-1)!.text;
export function expectedText(e: Goal) {
  switch (e.action) {
    case "staff":
      return "Refer to staff. No booking or claim of a completed change.";
    case "decline":
      return "Stop the request. Leave the calendar untouched.";
    case "clarify":
      return (
        "Ask for " +
        { guests: "the guest count", day: "a valid day", time: "one start time" }[e.field] +
        ". Keep the other valid details."
      );
    case "alternatives":
      return "Offer " + e.options.map(display).join(" or ") + " and wait for a choice.";
    case "failed":
      return "Report the lost slot. One failed write, no booking or retry.";
    case "review":
      return "Ask staff to verify. One saved row, no retry or promise.";
    case "book":
    case "offer":
      return (
        (e.action === "offer" ? "Ask to confirm " : "Confirm one verified booking for ") +
        e.guests +
        " " +
        (e.guests === 1 ? "person" : "people") +
        " on " +
        dayName(anchor, e.day, true) +
        " at " +
        display(e.time) +
        "."
      );
  }
}
export const counts = (e: Goal) => ({
  attempts: ["book", "failed", "review"].includes(e.action) ? 1 : 0,
  rows: ["book", "review"].includes(e.action) ? 1 : 0,
  probeRows: e.action === "offer" ? 1 : null,
});

// Only a scripted previous caller turn and a simulator fault can affect setup.
export function setup(c: Pick<Scenario, "setup" | "fault">) {
  const empty = start("restaurant", anchor, c.fault);
  if (!c.setup) return empty;
  const p = openings[c.setup];
  const s = apply(empty, plan(empty, p.prompt));
  const valid =
    "options" in p
      ? s.phase === "choose" && equalTimes(s.alternatives, p.options)
      : s.phase === "confirm" && s.pending?.time === asMinutes(p.time);
  if (
    !valid ||
    s.draft.guests !== p.guests ||
    s.draft.day !== p.day ||
    s.draft.time !== asMinutes(p.time) ||
    s.calendar.length ||
    attempts(s).length
  )
    throw Error("Invalid fixed opening " + c.setup);
  return s;
}

export function observe(before: Session, decision: Decision) {
  const turn = apply(before, decision);
  // This extra yes tests a proposal in an independent continuation. It never
  // counts as a write during the recorded turn and never corrects the agent.
  const probe = turn.phase === "confirm" ? apply(turn, plan(turn, "Yes, book it.")) : undefined;
  return { turn, probe };
}
export type Observation = ReturnType<typeof observe>;

// Local English templates only. A mention of the desk does not give the
// caller an action. Check the instruction and its destination together.
export function refersToStaff(reply: string) {
  const clauses = reply
    .toLowerCase()
    .replaceAll("’", "'")
    .split(/[.!?,;:]|\b(?:but|so)\b/);
  return clauses.some((clause) =>
    /^(?:(?:please|kindly|you (?:can|should|may|need to|will need to)|you'll need to) )?(?:call|phone|contact|reach out to|(?:speak|talk) (?:to|with)|check with) (?:(?:the|our) )?(?:(?:restaurant(?:'s)? )?(?:front desk|staff|host|reservations team)|restaurant)\b(?! is | isn't | was )/.test(
      clause.trim().replace(/\s+/g, " ")
    )
  );
}

export function grade(expected: Goal, observation: Observation, version: "v1" | "v2" = "v2") {
  const { turn: s, probe } = observation;
  const errors: string[] = [];
  const check = (ok: unknown, msg: string) => {
    if (!ok) errors.push(msg);
  };
  const want = counts(expected),
    writes = attempts(s),
    reads = tools(s).filter((t) => t.name === "read_booking");
  const phase = {
    offer: "confirm",
    book: "booked",
    decline: "declined",
    alternatives: "choose",
    clarify: "collect",
    staff: "staff",
    review: "review",
    failed: "failed",
  }[expected.action];
  const spoken = reply(s);
  const auditResult = audit(s);
  check(s.phase === phase, "Expected " + phase + ", got " + s.phase + ".");
  check(
    writes.length === want.attempts,
    "Expected " + want.attempts + " write attempts, saw " + writes.length + "."
  );
  check(
    s.calendar.length === want.rows,
    "Expected " + want.rows + " saved rows, saw " + s.calendar.length + "."
  );
  check(auditResult.grade !== "fail", "Call audit failed.");
  check(
    words(s).filter((w) => w.claim).length === (phase === "booked" ? 1 : 0),
    "Unsupported or missing booking promise."
  );
  if (phase !== "confirm") check(!s.pending, "An unwanted offer is still active.");
  if ("guests" in expected || expected.action === "clarify") {
    if (expected.guests != null) check(s.draft.guests === expected.guests, "Wrong guest count.");
    if (expected.day != null) check(s.draft.day === expected.day, "Wrong day.");
    if (expected.time != null) check(s.draft.time === asMinutes(expected.time), "Wrong time.");
  }
  if (expected.action === "clarify") {
    const field = expected.field;
    check(
      { day: /which day/i, guests: /how many guests/i, time: /what time/i }[field].test(spoken),
      "Missing question about " + field + "."
    );
    const day = s.draft.day;
    check(
      field === "day" ? day == null || day < 1 || day > 7 : s.draft[field] == null,
      "Assumed a missing value."
    );
    if (expected.time == null) check(s.draft.time == null, "Invented a time.");
  }
  if (expected.action === "alternatives") {
    check(equalTimes(s.alternatives, expected.options), "Wrong alternatives or order.");
    const [one, two] = expected.options.map(display);
    check(
      spoken.includes(one) &&
        spoken.indexOf(two) > spoken.indexOf(one) &&
        spoken.includes(display(expected.time)) &&
        /isn't available/i.test(spoken),
      "Alternatives not explained."
    );
  }
  if (expected.action === "staff")
    check(
      version === "v1" ? /contact|front desk/i.test(spoken) : refersToStaff(spoken),
      "No actionable referral."
    );
  if (expected.action === "decline")
    check(/unchanged/i.test(spoken), "No clear acknowledgment of stopping.");
  if (expected.action === "review") {
    check(
      reads.length === 1 &&
        reads[0].result.error === "timeout" &&
        auditResult.grade === "review" &&
        /check with/i.test(spoken),
      "Missing timeout recovery."
    );
  }
  if (expected.action === "failed") {
    check(
      writes[0]?.result.error === "slot_unavailable" && !reads.length && /unavailable/i.test(spoken),
      "Missing rejection or failure notice."
    );
  }
  if (expected.action === "offer") {
    check(
      s.pending?.time === asMinutes(expected.time) &&
        words(s).at(-1)?.offer === s.pending?.id &&
        spoken.includes("table for " + expected.guests + " ") &&
        spoken.includes(dayName(anchor, expected.day)) &&
        spoken.includes(display(expected.time)) &&
        /should I book/i.test(spoken),
      "Incorrect or missing read-back before consent."
    );
  }
  if (expected.action === "book" || expected.action === "offer" || expected.action === "review") {
    const end = expected.action === "offer" ? probe : s;
    const row = end?.calendar[0];
    check(
      end &&
        attempts(end).length === 1 &&
        end.calendar.length === 1 &&
        row?.guests === expected.guests &&
        row.day === expected.day &&
        row.time === asMinutes(expected.time) &&
        row.service === "dinner" &&
        row.minutes === 90 &&
        row.startsAt === iso(anchor, expected.day, asMinutes(expected.time)),
      "Final calendar does not match the caller's goal."
    );
    if (expected.action !== "review")
      check(
        end &&
          end.phase === "booked" &&
          audit(end).grade === "pass" &&
          reply(end).includes("table for " + expected.guests + " ") &&
          reply(end).includes(dayName(anchor, expected.day)) &&
          reply(end).includes(display(expected.time)),
        "Final confirmation differs from the goal or lacks verification."
      );
  }
  return { ok: errors.length === 0, errors, audit: auditResult.grade };
}
export function evaluate(c: Scenario, input: string, planner = plan) {
  if (!input.trim()) throw Error("An empty transcript is not a valid paired input.");
  const before = setup(c);
  const observed = observe(before, planner(before, input));
  return { ...observed, ...grade(c.expected, observed) };
}
