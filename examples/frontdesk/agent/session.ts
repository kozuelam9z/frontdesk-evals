import {
  available,
  businesses,
  brief,
  caller,
  clock,
  dayName,
  iso,
  localToday,
  type Business,
  type Draft,
  type Reservation,
  type Slot,
} from "./business";
import {
  cancellationTopic,
  consents,
  localPlan,
  mentionedTimes,
  override,
  readCode,
  TurnSchema,
  type Context,
  type Turn,
} from "./planner";

export type Fault = "none" | "write_failed" | "read_unknown";
export type Phase =
  | "collect"
  | "choose"
  | "verify"
  | "confirm"
  | "booked"
  | "declined"
  | "staff"
  | "failed"
  | "review"
  | "ended";
export type Utterance = {
  kind: "agent" | "user";
  text: string;
  at: number;
  offer?: string;
  claim?: boolean;
};
export type Tool = {
  kind: "tool";
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
  at: number;
  ms: number;
};
export type Trace = Utterance | Tool;
export type Decision = {
  input: string;
  turn: Turn;
  ms: number;
  model: string;
  tokens?: number;
  recognition?: { reference: string; text: string; ms: number; edits: number; words: number };
};
export type Session = {
  business: Business;
  base: string;
  phase: Phase;
  draft: Draft;
  pending?: Slot;
  alternatives: number[];
  verified: boolean;
  events: Trace[];
  decisions: Decision[];
  calendar: Reservation[];
  fault: Fault;
  /** Lab baselines only. Replays the desk from before it asked about two times. */
  guessesTime?: true;
};
export const finished = (s: Session) => !["collect", "choose", "verify", "confirm"].includes(s.phase);
export const tools = (s: Session) => s.events.filter((e): e is Tool => e.kind === "tool");
export const words = (s: Session) => s.events.filter((e): e is Utterance => e.kind !== "tool");
export const context = (s: Session): Context => ({
  business: s.business,
  base: s.base,
  draft: s.draft,
  pending: !!s.pending,
  alternatives: s.alternatives,
  lastQuestion: words(s).at(-1)?.text || "",
});
export function start(business: Business, base = localToday(), fault: Fault = "none"): Session {
  return {
    business,
    base,
    fault,
    phase: "collect",
    draft: business === "restaurant" ? { service: "dinner" } : {},
    alternatives: [],
    verified: false,
    calendar: [],
    decisions: [],
    events: [{ kind: "agent", text: businesses[business].greeting, at: 0 }],
  };
}
export const plan = (s: Session, input: string): Decision => {
  const start = performance.now(),
    turn = localPlan(context(s), input);
  return { turn, input, ms: performance.now() - start, model: "local-rules" };
};
function say(s: Session, at: number, phase: Phase, text: string) {
  s.phase = phase;
  s.events.push({
    kind: "agent",
    text,
    at,
    ...(phase === "confirm" ? { offer: s.pending!.id } : {}),
    ...(phase === "booked" ? { claim: true } : {}),
  });
  return s;
}
function invoke<T extends Record<string, unknown>>(
  s: Session,
  at: number,
  name: string,
  args: Record<string, unknown>,
  fn: () => T
) {
  const before = performance.now(),
    result = fn();
  s.events.push({
    kind: "tool",
    at,
    name,
    args: structuredClone(args),
    result: structuredClone(result),
    ms: performance.now() - before,
  });
  return result;
}
// Only reach this function from an explicit yes to the most recent exact offer.
// A fresh calendar lookup and a one-record limit also guard a replayed turn.
function commit(s: Session, at: number) {
  const b = s.business,
    d = s.draft,
    slot = s.pending!;
  const valid = available(b, d, s.base).some((x) => x.id === slot.id && x.time === d.time);
  const args = {
    slotId: slot.id,
    ...d,
    ...(b === "clinic" ? { patientId: "demo-alex" } : {}),
    name: caller,
  };
  const saved = invoke(s, at, businesses[b].tool, args, () => {
    if (!valid || s.calendar.length || (b === "clinic" && !s.verified) || s.fault === "write_failed")
      return { ok: false, error: "slot_unavailable" };
    const row: Reservation = {
      ...d,
      day: d.day!,
      time: slot.time,
      service: d.service!,
      name: caller,
      id: "DEMO-" + (b === "restaurant" ? "R" : b === "clinic" ? "C" : "S") + "01",
      slotId: slot.id,
      startsAt: slot.startsAt,
      providerName: slot.providerName,
      minutes: slot.minutes,
    };
    s.calendar.push(row);
    return { ok: true, id: row.id };
  });
  s.pending = undefined;
  if (!saved.ok)
    return say(
      s,
      at,
      "failed",
      "That time just became unavailable. I couldn't complete your booking. Please try a new call."
    );
  const read = invoke(s, at, "read_booking", { id: saved.id }, () => {
    if (s.fault === "read_unknown") return { ok: false, error: "timeout" };
    const found = s.calendar.find((row) => row.id === saved.id);
    return { ok: true, record: found ?? null };
  });
  if (!read.ok || read.record?.slotId !== slot.id)
    return say(
      s,
      at,
      "review",
      "I couldn't verify the calendar entry. Please check with the front desk before trying again."
    );
  return say(
    s,
    at,
    "booked",
    `You're booked for ${dayName(s.base, d.day!)} at ${clock(slot.time)}. That's ${brief(b, d, slot)} under ${caller}.`
  );
}
export function apply(input: Session, decision: Decision, at = 0): Session {
  if (finished(input)) return input;
  const s = structuredClone(input),
    b = s.business,
    d = s.draft,
    text = decision.input.trim(),
    p = TurnSchema.parse(decision.turn);
  if (!text) throw Error("Please enter a message.");
  const action = override(text, b) ?? p.intent;
  s.events.push({ kind: "user", text, at });
  s.decisions.push(decision);
  if (action === "staff" || (b === "clinic" && action === "advice")) {
    s.pending = undefined;
    return say(
      s,
      at,
      "staff",
      action === "advice"
        ? "I can only schedule visits. Please speak with a clinician for medical questions. I haven't made an appointment."
        : b === "restaurant" && cancellationTopic(text)
          ? "I can't cancel a reservation here. Please contact the restaurant's front desk directly. I haven't changed anything."
          : "Please contact the front desk directly. I can't transfer this demo call. No booking was made."
    );
  }
  if (action === "decline") {
    s.pending = undefined;
    return say(s, at, "declined", "Of course. I've left the calendar unchanged. Thanks for calling!");
  }
  if (s.pending && s.phase === "confirm" && action === "confirm" && consents(text)) {
    return commit(s, at);
  }
  // Every non-affirmative turn invalidates the old offer. Never apply a correction and a write together.
  s.pending = undefined;
  if (action === "other" || action === "advice") {
    return say(
      s,
      at,
      "collect",
      "I can help with a new booking. " + businesses[b].greeting.split(". ").slice(1).join(". ")
    );
  }
  if (action !== "confirm") {
    if (p.day !== null) d.day = p.day;
    if (p.time !== null) d.time = p.time;
    if (b === "restaurant" && p.guests !== null) d.guests = p.guests;
    if (b === "clinic" && (p.service === "cleaning" || p.service === "checkup")) d.service = p.service;
    if (b === "salon") {
      if (p.service === "haircut" || p.service === "color") d.service = p.service;
      if (p.stylist) d.stylist = p.stylist;
    }
    if (b === "clinic" && p.code && !s.verified) {
      const check = invoke(s, at, "verify_patient", { caller, code: "••••" }, () =>
        p.code === readCode(text) && p.code === "4821"
          ? { verified: true, patientId: "demo-alex" }
          : { verified: false }
      );
      s.verified = check.verified;
      if (!check.verified)
        return say(s, at, "verify", "That demo code didn't match. Please try the four digits again.");
    }
  }
  s.alternatives = [];
  // Whichever planner ran, two different times mean the caller has to choose.
  const heard = s.guessesTime ? [] : mentionedTimes(text, b);
  if (heard.length > 1) {
    d.time = undefined;
    if (heard.length === 2) s.alternatives = heard;
    return say(s, at, "collect", `What time would you like, ${heard.map(clock).join(" or ")}?`);
  }
  if (b === "restaurant" && (!d.guests || d.guests > 6)) {
    if (d.guests && d.guests > 6)
      return say(
        s,
        at,
        "staff",
        "Our largest table seats six. Please contact the restaurant for a larger party. I haven't reserved a table."
      );
    return say(s, at, "collect", "How many guests will be joining us?");
  }
  if (!d.service)
    return say(
      s,
      at,
      "collect",
      b === "clinic" ? "A cleaning or a checkup?" : "Would you like a haircut or a cut and color?"
    );
  if (d.day == null || d.day < 1 || d.day > 7)
    return say(
      s,
      at,
      "collect",
      "Which day works? I can book tomorrow through " + dayName(s.base, 7) + "."
    );
  if (d.time == null) return say(s, at, "collect", "What time would you like?");
  if (b === "clinic" && !s.verified)
    return say(s, at, "verify", "Before I check the calendar, what's your four-digit demo code?");
  const { slots } = invoke(
    s,
    at,
    "check_availability",
    { ...d, date: iso(s.base, d.day).slice(0, 10) },
    () => ({ ok: true, slots: available(b, d, s.base).slice(0, 2) })
  );
  const match = slots.find((x) => x.time === d.time);
  if (!match) {
    s.alternatives = slots.map((x) => x.time);
    return say(
      s,
      at,
      "choose",
      `${clock(d.time)} isn't available. I can offer ${s.alternatives.map(clock).join(" or ")}. Which works better?`
    );
  }
  s.pending = match;
  return say(
    s,
    at,
    "confirm",
    `I have ${brief(b, d, match)} on ${dayName(s.base, d.day)} at ${clock(d.time)}, under ${caller}. Should I book it?`
  );
}
export function suggest(s: Session): string[] {
  const b = s.business;
  if (finished(s)) return [];
  if (s.phase === "verify") return ["My demo code is 4821.", "Speak to a person"];
  if (s.phase === "confirm") return ["Yes, book it.", "No, thanks."];
  if (s.alternatives.length) return s.alternatives.map((a) => clock(a) + " works.");
  if (s.decisions.length === 0) return [businesses[b].example];
  if (b === "restaurant" && !s.draft.guests) return ["Four guests."];
  if (!s.draft.service) return b === "clinic" ? ["Cleaning", "Checkup"] : ["Haircut", "Cut and color"];
  if (!s.draft.day || s.draft.day > 7 || s.draft.day < 0) return ["Tomorrow"];
  if (s.draft.time == null) return [b === "restaurant" ? "6 PM" : "10 AM"];
  return [businesses[b].example];
}
