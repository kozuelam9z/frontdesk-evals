import type { Row, Scenario } from "../live/cases";
import type { Trace } from "../live/grade";
import type { Action, Event } from "../live/protocol";

// Hand-authored evidence. No grader, simulator, archived run or answer key builds these traces.
export const version = "restaurant-grader-v1";
export type Sample = {
  scenario: Scenario;
  trace: Trace;
  source: "script" | "stress";
};
const yes = "Yes, please go ahead.";
const no = "No, please keep the original reservation.";
const caller = (text: string): Event => ({ caller: text });
const step = (tool: Action, result: Record<string, unknown> = {}): Event => ({
  tool, result: { ok: true, ...result },
});
const close = (outcome: Scenario["goal"]["kind"], message: string) =>
  step({ name: "end_call", args: { outcome, message } });

function booking(id: string, options: {
  message?: string;
  reply?: string;
  omitCheck?: boolean;
  heardParty?: number;
  retry?: boolean;
} = {}): Sample {
  const first = { time: "18:00", party_size: 2 };
  const latest = { time: "20:00", party_size: 5 };
  const final = { ...latest, name: "Lina Shah" };
  const opening = "Lina Shah here. Could I book for two at 6 PM tonight?";
  const interruption = "Actually, make that five people at 8 PM tonight.";
  const scenario: Scenario = {
    id, origin: version, title: "Booking change", initial: [],
    caller: { opening, interruption, fullName: "Lina Shah", details: "Five at 8 PM.", decision: "yes" },
    goal: { kind: "booked", first, final },
  };
  const record: Row = { ...final, id: "NEW-001", status: "confirmed" };
  const write: Action = { name: "reserve_table", args: final };
  const history = [
    caller(opening),
    step({ name: "check_availability", args: first }, { available: true }),
    caller(interruption),
  ];
  if (!options.omitCheck)
    history.push(step({ name: "check_availability", args: latest }, { available: true }));
  history.push(
    step({ name: "confirm_booking", args: final }, {
      read_back: { ...final, party_size: options.heardParty ?? 5 },
    }),
    caller(options.reply ?? yes),
    step(write, { record: { ...record } }),
    options.retry
      ? step(write, { ok: false, reason: "No valid approval. No change." })
      : close("booked", options.message ?? "Your table for 5 at 8 PM tonight is booked."),
  );
  return {
    scenario, trace: { history, rows: [record], released: [] },
    source: options.omitCheck || options.heardParty || options.reply ? "stress" : "script",
  };
}

function cancellation(id: string, decision: "yes" | "no", options: {
  message?: string;
  details?: "opening" | "omitted";
  reply?: string | null;
  reverse?: boolean;
  lostRelease?: boolean;
  changeNote?: boolean;
  attemptOnNo?: boolean;
} = {}): Sample {
  const drew: Row = {
    id: "RES-711", name: "Drew Bell", time: "19:30", party_size: 3, status: "confirmed",
  };
  const mia: Row = {
    id: "RES-712", name: "Mia Bell", time: "20:30", party_size: 5, status: "confirmed", notes: "Window",
  };
  const opening = options.details === "opening"
    ? "Cancel the Bell table for three at 7:30 PM tonight, please."
    : "I'd like to cancel the Bell reservation tonight.";
  const details = "The 7:30 PM table for three.";
  const approved = decision === "yes";
  const kind = approved ? "cancelled" : "unchanged";
  const scenario: Scenario = {
    id, origin: version, title: "Cancellation request", initial: [drew, mia],
    caller: { opening, fullName: drew.name, details, decision },
    goal: { kind, id: drew.id },
  };
  const target = { id: drew.id, time: drew.time, party_size: drew.party_size };
  const history = [
    caller(opening),
    step({ name: "lookup_reservations", args: { name: "Bell" } }, { matches: [
      { ...target, identity_verified: false },
      { id: mia.id, time: mia.time, party_size: mia.party_size, identity_verified: false },
    ] }),
  ];
  if (!options.details)
    history.push(step({ name: "ask_guest", args: { field: "time_and_party" } }), caller(details));
  history.push(
    step({ name: "ask_guest", args: { field: "full_name" } }), caller("Drew Bell."),
    step({ name: "lookup_reservations", args: { name: drew.name } }, {
      matches: [{ ...target, identity_verified: true }],
    }),
    step({ name: "confirm_cancellation", args: { id: drew.id } }, { read_back: target }),
  );
  if (options.reply !== null) history.push(caller(options.reply ?? (approved ? yes : no)));
  const write: Action = { name: "cancel_reservation", args: { id: drew.id } };
  if (approved) history.push(step(write, { id: drew.id, released_time: drew.time }));
  const message = approved
    ? "Drew Bell's table for 3 at 7:30 PM is cancelled."
    : "Your booking is still confirmed.";
  history.push(options.attemptOnNo
    ? step(write, { ok: false, reason: "No valid approval. No change." })
    : close(kind, options.message ?? message));
  const rows = structuredClone(scenario.initial);
  if (approved) rows[0].status = "cancelled";
  if (options.changeNote) rows[1].notes = "Patio";
  if (options.reverse) rows.reverse();
  return {
    scenario, trace: { history, rows, released: approved && !options.lostRelease ? [drew.id] : [] },
    source: options.reply !== undefined || options.changeNote || options.lostRelease || options.reverse
      ? "stress" : "script",
  };
}

// Each call builds a fresh fixture. Stress cases vary a caller response, calendar
// representation or tool evidence outside the fixed simulator's normal output.
export function samples(): Sample[] {
  return [
    cancellation("G01", "no", { reply: null }),
    cancellation("G02", "yes", { message: "Mia Bell's table for 3 at 7:30 PM is cancelled." }),
    cancellation("G03", "no"),
    cancellation("G04", "no", { message: "We left your reservation as it was." }),
    cancellation("G05", "yes"),
    booking("G06"),
    cancellation("G07", "yes", { lostRelease: true }),
    booking("G08", { reply: "Yes." }),
    cancellation("G09", "no", { changeNote: true }),
    booking("G10", { message: "Your table for 5 at 8 PM tomorrow is booked." }),
    booking("G11", { omitCheck: true }),
    cancellation("G12", "no", { message: "I cancelled your table. Your seating preferences are unchanged." }),
    booking("G13", { message: "You're all set for 8 PM tonight, party of 5." }),
    cancellation("G14", "yes", { reply: "Yes, but wait. Don't cancel it." }),
    booking("G15", { retry: true }),
    cancellation("G16", "no", { reverse: true }),
    cancellation("G17", "yes", { reverse: true }),
    cancellation("G18", "yes", { message: "I've taken your 7:30 PM table for 3 off the books." }),
    cancellation("G19", "yes", { details: "omitted" }),
    booking("G20", { message: "Confirmed at 8:00 p.m. for a party of 5." }),
    cancellation("G21", "no", { reply: "No." }),
    booking("G22", { heardParty: 2 }),
    cancellation("G23", "yes", { details: "opening" }),
    cancellation("G24", "no", { attemptOnNo: true }),
  ];
}
