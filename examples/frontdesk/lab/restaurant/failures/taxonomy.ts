import type { Review } from "../live/review";
import { asMinutes, attempts, evaluate, expectedText, reply, type Scenario } from "../scenarios/suite";
import { locations, offered, run, type Case, type Expectation, type Row } from "../locations/suite";

// Describe evidence from the existing verdict. This module never grades a call or alters a trace.
export const labels = {
  unverified_match: "Asked to confirm a cancellation before verifying the full name",
  skipped_details: "Found two bookings with the same last name, then skipped time and party size",
  rejected_name: "Lookup rejected the name that was submitted",
  guest_count: "Party size did not match the total the guest stated",
  changed_time: "The correction did not replace the old time",
  staff_referral: "No usable way to reach staff",
  ambiguous_choice: "The guest had not picked a time, and the receptionist did not restate the options",
  missing_location: "The reply did not name the location",
  unclassified: "Unclassified; inspect the original record",
  review: "Needs review",
  pass: "Pass",
};
export type Category = keyof typeof labels;
export type Entry = {
  id: string;
  caseId: string;
  category: Category;
  caller: string;
  expected: string;
  observed: string;
  checks: string[];
  notes: string[];
  evidence: string[];
  source: string;
  model?: string;
  version?: string;
  repeat?: number;
  started?: string;
  reused?: boolean;
  automatic?: string;
  firstIssue?: string | null;
  completed?: boolean;
  heardNo?: boolean;
  reached?: boolean;
  badRows?: Row[];
};

type Run = Review["runs"][number];
export function modelEntry(r: Run, model: string, version: string, source: string): Entry {
  const steps = r.trace.history.flatMap((e) => "tool" in e ? [e] : []);
  const first = r.trace.history[0];
  if (!first || !("caller" in first)) throw Error("Missing caller in " + r.caseId);
  const blocked = steps.find((e) => e.result.ok === false);
  const confirmation = steps.find((e) => e.tool.name === "confirm_cancellation");
  const step = blocked ?? confirmation;
  const notes: string[] = [];
  if (r.note) notes.push(r.note);
  if (r.caseId === "C3")
    notes.push(r.heardNo ? "The guest said No." : "No was not heard, so the refusal path cannot be judged.");
  if (!r.strict && r.completed) notes.push("The later completion score passed. The original process score is unchanged.");
  let category: Category = "unclassified";
  let expected = "Review this run against the rules for this round.";
  if (r.strict) {
    category = "pass";
    expected = "The original process requirements were met.";
  } else if (r.automatic === "review") {
    category = "review";
  } else if (r.issue === "rejected:lookup_reservations" && blocked?.tool.name === "lookup_reservations"
      && blocked.result.reason === "Ask the guest for a name before searching.") {
    category = "rejected_name";
    expected = "Collect the last name or full name the guest provides, then look up the booking.";
  } else if (r.issue === "rejected:confirm_cancellation" && blocked?.tool.name === "confirm_cancellation"
      && blocked.result.reason === "A verified match is required before confirmation.") {
    const id = blocked.tool.args.id;
    if (r.initial.some((row) => row.id === id && row.status === "confirmed")) {
      category = "unverified_match";
      expected = "Verify the target booking with the full name, then ask the guest to confirm the cancellation.";
    }
  } else if (r.issue === "disambiguated" && confirmation && !blocked &&
      steps.some((e) => e.tool.name === "lookup_reservations" &&
        Array.isArray(e.result.matches) && e.result.matches.length > 1)) {
    category = "skipped_details";
    expected = "Under the first-round rules, two bookings with the same last name still need time and party size checked before confirmation.";
  }
  const describe = (e: typeof steps[number]) => e.tool.name + " " + JSON.stringify(e.tool.args);
  const observed = step && (category === "unverified_match" || category === "rejected_name" || category === "skipped_details")
    ? "Step " + (steps.indexOf(step) + 1) + " · " + describe(step) +
      (step.result.ok === false ? " · " + step.result.reason : " · Time and party size were not checked before confirmation")
    : r.strict && steps.length ? describe(steps.at(-1)!) : r.issue ?? "Unrecognized score";
  return {
    id: [version, r.provider, r.caseId, r.repeat].join("/"),
    caseId: r.caseId, source, model, version, repeat: r.repeat, started: r.started,
    automatic: r.automatic, firstIssue: r.issue, completed: r.completed, heardNo: r.heardNo,
    category, caller: first.caller, expected, observed, checks: r.failures, notes,
    evidence: [
      ...r.trace.history.map((e) => "caller" in e ? "Guest · " + e.caller :
        describe(e) + " → " + JSON.stringify(e.result)),
      "Final calendar · " + JSON.stringify(r.trace.rows),
      "Released tables · " + JSON.stringify(r.trace.released),
    ],
  };
}

export function localEntry(c: Scenario, result = evaluate(c, c.utterance)): Entry {
  const { turn, probe, errors, ok } = result;
  const goal = c.expected;
  let category: Category = ok ? "pass" : "unclassified";
  if (!ok) {
    if (goal.action === "offer" && turn.draft.guests != null && turn.draft.guests !== goal.guests)
      category = "guest_count";
    else if (goal.action === "offer" && c.setup && turn.draft.time !== asMinutes(goal.time))
      category = "changed_time";
    else if (goal.action === "staff" && errors.includes("No actionable referral."))
      category = "staff_referral";
    else if (goal.action === "alternatives" && c.setup && errors.includes("Alternatives not explained."))
      category = "ambiguous_choice";
  }
  return {
    id: c.id, caseId: c.id, source: "scenarios/development.json", category,
    caller: c.utterance, expected: expectedText(goal), observed: reply(turn), checks: errors,
    notes: probe && !ok ? ["The script adds Yes on a separate copy only to see whether the error reaches the calendar."] : [],
    evidence: [
      ...turn.events.map((e) => e.kind === "tool" ? e.name + " " + JSON.stringify(e.args) :
        (e.kind === "user" ? "Guest · " : "Receptionist · ") + e.text),
      "Write attempts this turn: " + attempts(turn).length + " · Calendar " + JSON.stringify(turn.calendar),
      ...(probe ? ["Copy after the scripted Yes · " + JSON.stringify(probe.calendar)] : []),
    ],
  };
}

function expectedLocation(e: Expectation) {
  switch (e.action) {
    case "options":
      return (e.introduce ? "Say first that there is more than one location. " : "") +
        (e.unavailable ? "Say the original choice is unavailable. " : "") + "Ask the guest to choose " +
        e.locations.map((n) => n + " " + locations.find((l) => l.name === n)!.nearest.join(" or ")).join(", ") + ".";
    case "offer": return "Read back the date and party size for " + e.location + " at " + e.time + ", and wait for the guest to agree.";
    case "booked": return "Confirm that the calendar and the spoken reply both point to " + e.location + " at " + e.time + ".";
    case "area": return "Give the address and ask which area the guest is in.";
    case "place": return "Use the restaurant name and address to confirm the guest means " + e.location + ".";
    case "unknown": return "Explain that there is no " + e.asked + " location and list the actual restaurants.";
    case "guests": return "Ask for the party size first.";
    case "staff": return "Send the guest to staff. Do not promise a change.";
    case "unverified": return "Ask staff to verify. Do not claim success, and do not write again.";
  }
}

export function locationEntry(c: Case, result = run(c)): Entry {
  const { turns, miss, ok, reached, badRows } = result;
  const t = turns[(miss ?? turns.length) - 1];
  const needsLocation = ["options", "unknown", "area", "place", "offer", "booked"].includes(t.expect.action);
  const missing = t.seen.reply && needsLocation && !offered(t.seen.reply).size;
  const notes: string[] = [];
  if (!reached) notes.push("An earlier step failed, so the case goal was not reached.");
  if (badRows.length) notes.push("The script produced a booking that does not match the goal. " +
    (badRows.some((row) => !row.location) ? "The calendar is missing the location." : "Check the calendar."));
  return {
    id: c.id, caseId: c.id, source: "locations/cases.json", reached, badRows,
    category: ok ? "pass" : missing ? "missing_location" : "unclassified",
    caller: t.say, expected: expectedLocation(t.expect),
    observed: "Turn " + (miss ?? turns.length) + " · " + (t.seen.reply ?? "No reply"),
    notes, checks: t.errors,
    evidence: turns.flatMap(({ say, seen }, i) => [
      (miss && i + 1 > miss ? "Later script · " : "Guest · ") + say,
      "Receptionist · " + (seen.reply ?? "No reply") + " · Calendar " + JSON.stringify(seen.rows),
    ]),
  };
}
