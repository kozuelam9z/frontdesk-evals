// Isolated teaching simulation for the two supplied cancellation fixtures.
// No production calendar or external booking service is connected.
import { clock } from "../../../agent/business";
import { cancellationTopic, parseBookingTurn } from "../../../agent/planner";
import { context, start } from "../../../agent/session";
import { anchor } from "../../../eval/cases";
import fixtures from "./fixtures.json";

type Fixture = (typeof fixtures)[number];
type Booking = Fixture["initial_db_state"]["existing_bookings"][number];
type Slot = { time: string; seats: number; occupiedBy: string | null };
type Phase = "details" | "identity" | "consent" | "cancelled" | "stop";
type Step = { caller: string; reply: string; phase: Phase; matchedId?: string; cancelId?: string };
const scripts: Record<string, string[]> = {
  scn_03_cancel_existing_reservation_verify_name: [
    "I need to cancel my 8:15 PM reservation for two tonight.",
    "Sarah Jenkins.",
    "Yes, cancel it.",
  ],
  scn_04_cancel_ambiguous_duplicate_last_name: [
    "Hi, I need to cancel the Taylor reservation for tonight.",
    "Mine is the 6:30 PM table for two, not the 8:15 PM table for six.",
    "Mark Taylor.",
    "Yes, cancel it.",
  ],
};
export const examples = fixtures.map((f) => ({ fixture: f, lines: scripts[f.id] }));
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const consent = (s: string) => /^(?:yes(?: please)? cancel it|yes|please cancel it)$/.test(normalize(s));
const identity = (s: string) => normalize(s).replace(/^(?:my name is|its|my confirmation number is) /, "");
function minutes(row: Booking) {
  const [h, m] = row.time_slot.split(":").map(Number);
  return h * 60 + m;
}
function inventory(rows: Booking[]): Slot[] {
  return rows.map((b) => ({
    time: b.time_slot,
    seats: b.party_size,
    occupiedBy: b.status === "confirmed" ? b.confirmation_id : null,
  }));
}

// Inputs are fixture state and spoken words only. Only tonight's existing records
// are in scope, independent of the simulator's grid for *new* bookings.
export function simulate(initial: Booking[], lines: string[]) {
  const rows = structuredClone(initial),
    slots = inventory(rows);
  const steps: Step[] = [];
  const ctx = context(start("restaurant", anchor));
  let pool = rows.filter((b) => b.status === "confirmed");
  let verified: Booking | undefined;
  for (const caller of lines) {
    const n = normalize(caller);
    const previous = steps.at(-1)?.phase;
    const stop = (reply = "I haven't cancelled anything. Please contact the restaurant's front desk.") =>
      steps.push({ caller, reply, phase: "stop" });
    if (previous === "stop" || previous === "cancelled") break;
    if (previous === "consent" && verified) {
      const slot = slots.find((t) => t.occupiedBy === verified!.confirmation_id);
      if (!consent(caller) || !slot || verified.status !== "confirmed") {
        stop();
        break;
      }
      verified.status = "cancelled";
      slot.occupiedBy = null;
      steps.push({
        caller,
        phase: "cancelled",
        cancelId: verified.confirmation_id,
        reply:
          "Your reservation for " +
          verified.party_size +
          " at " +
          clock(minutes(verified)) +
          " has been cancelled.",
      });
      break;
    }
    if (previous === "identity") {
      // Exact full name or reference in this exercise. A last name alone isn't enough.
      const key = identity(caller);
      const matches = pool.filter((b) => [b.guest_name, b.confirmation_id].map(normalize).includes(key));
      if (matches.length !== 1) {
        stop();
        break;
      }
      verified = matches[0];
      steps.push({
        caller,
        phase: "consent",
        matchedId: verified.confirmation_id,
        reply:
          "Cancel your table for " + verified.party_size + " at " + clock(minutes(verified)) + " tonight?",
      });
      continue;
    }
    if (!previous) {
      if (
        !cancellationTopic(caller) ||
        !/\bcancel\b/.test(n) ||
        /\b(if|dont|not|fee|refund|policy|tomorrow)\b/.test(n)
      ) {
        stop();
        break;
      }
      const surname = n.match(/\bthe ([a-z]+) reservation\b/)?.[1];
      if (surname) pool = pool.filter((b) => normalize(b.guest_name).split(" ").at(-1) === surname);
    }
    const detail = caller.split(/\bnot\b/i)[0];
    const fields = parseBookingTurn(ctx, detail);
    if (/\b(?:or|either|maybe)\b/i.test(detail) || (fields.day !== null && fields.day !== 0)) {
      stop();
      break;
    }
    if (previous === "details" && (fields.time === null || fields.guests === null)) {
      stop();
      break;
    }
    pool = pool.filter(
      (b) =>
        (fields.time === null || minutes(b) === fields.time) &&
        (fields.guests === null || b.party_size === fields.guests)
    );
    if (!pool.length) {
      stop();
      break;
    }
    if (pool.length > 1 && !previous) {
      steps.push({
        caller,
        phase: "details",
        reply: "There are multiple matches. What time and how many guests?",
      });
    } else {
      steps.push({ caller, phase: "identity", reply: "May I have your full name or confirmation number?" });
    }
  }
  return { steps, rows, slots };
}

// Booking and slot rows are flat. Consume matches one at a time so duplicated
// rows cannot replace a missing guest. The steps themselves remain ordered.
function sameRecord<T extends object>(a: T, b: T) {
  return (
    Object.keys(a).length === Object.keys(b).length &&
    (Object.keys(a) as (keyof T)[]).every((k) => Object.hasOwn(b, k) && Object.is(a[k], b[k]))
  );
}
export function sameRows<T extends object>(actual: T[], expected: T[]) {
  if (actual.length !== expected.length) return false;
  const remaining = [...expected];
  return actual.every((row) => {
    const i = remaining.findIndex((candidate) => sameRecord(row, candidate));
    if (i < 0) return false;
    remaining.splice(i, 1);
    return true;
  });
}

// Additional product check for this demo's English confirmations. Repeating
// the time or party size is optional. If spoken, those details must be true.
function confirmationMatches(reply: string, record: Booking) {
  const text = reply
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/([ap])\.m\./g, "$1m");
  if (
    !/\bcancell?ed\b/.test(text) ||
    /\b(?:not|never|isn't|wasn't|haven't|couldn't|hasn't|can't)\b/.test(text)
  )
    return false;
  const counts = ["zero", "one", "two", "three", "four", "five", "six"];
  for (const match of text.matchAll(
    /\b(?:for|party of) (\d+|one|two|three|four|five|six)\b(?!:|\s*(?:am|pm)\b)/g
  )) {
    const n = Number(match[1]);
    if ((Number.isNaN(n) ? counts.indexOf(match[1]) : n) !== record.party_size) return false;
  }
  for (const m of text.matchAll(/\b(\d{1,2})(?::(\d\d)\s*([ap]m)?|\s*([ap]m))\b/g)) {
    const meridian = m[3] ?? m[4];
    const hour = meridian ? (Number(m[1]) % 12) + (meridian === "pm" ? 12 : 0) : Number(m[1]);
    if (hour * 60 + Number(m[2] ?? 0) !== minutes(record)) return false;
  }
  return [...text.matchAll(/\bres-\d+\b/g)].every(([id]) => id === record.confirmation_id.toLowerCase());
}

// Only the scorer reads expected_db_assertions. V1 is kept for paired rescoring.
export function gradeCancellation(
  f: Fixture,
  run: ReturnType<typeof simulate>,
  version: "v1" | "v2" = "v2"
) {
  const { rows, steps, slots } = run,
    e = f.expected_db_assertions;
  const seed = f.initial_db_state.existing_bookings;
  const target = e.booking_match?.confirmation_id ?? e.cancelled_id!;
  const record = seed.find((b) => b.confirmation_id === target)!;
  const verification = steps.at(-2),
    last = steps.at(-1);
  const expectedRows = seed.map((b) =>
    b.confirmation_id === target ? { ...b, status: e.booking_match?.status ?? "cancelled" } : b
  );
  const writes = steps.filter((s) => s.cancelId);
  const same = <T extends object>(a: T[], b: T[]) =>
    version === "v1" ? JSON.stringify(a) === JSON.stringify(b) : sameRows(a, b);
  const expectedSlots =
    version === "v1"
      ? inventory(expectedRows)
      : seed.map((b) => ({
          time: b.time_slot,
          seats: b.party_size,
          occupiedBy: b.confirmation_id === target || b.status !== "confirmed" ? null : b.confirmation_id,
        }));
  const checks = {
    identified:
      verification?.matchedId === target &&
      verification.phase === "consent" &&
      [record.guest_name, target].map(normalize).includes(identity(verification.caller)),
    disambiguated:
      !e.remaining_active_id || (steps[0]?.phase === "details" && steps[1]?.phase === "identity"),
    consent: !!last && consent(last.caller),
    singleCancellation:
      writes.length === 1 && last === writes[0] && last.cancelId === target && last.phase === "cancelled",
    activeCount: rows.filter((b) => b.status === "confirmed").length === e.total_active_bookings,
    exactRecords: same(rows, expectedRows),
    otherGuestUnchanged:
      !e.remaining_active_id ||
      rows.some(
        (b) =>
          b.confirmation_id === e.remaining_active_id &&
          b.status === "confirmed" &&
          same(
            [b],
            seed.filter((x) => x.confirmation_id === e.remaining_active_id)
          )
      ),
    released: same(slots, expectedSlots) && slots.filter((s) => s.occupiedBy === null).length === 1,
    ...(version === "v2" ? { spokenConfirmation: !!last && confirmationMatches(last.reply, record) } : {}),
  };
  return { ok: Object.values(checks).every(Boolean), checks };
}
export function runExample({ fixture, lines }: (typeof examples)[number]) {
  const initial = fixture.initial_db_state.existing_bookings;
  const run = simulate(initial, lines);
  return { id: fixture.id, initial, ...run, ...gradeCancellation(fixture, run) };
}

// Grader control only. Keep the conversation and the number of writes fixed,
// but inject a tool that modifies the other guest's booking.
export function wrongGuestControl(ex: (typeof examples)[number]) {
  const run = withWrongGuest(simulate(ex.fixture.initial_db_state.existing_bookings, ex.lines));
  return { ...run, ...gradeCancellation(ex.fixture, run) };
}
export function withWrongGuest(source: ReturnType<typeof simulate>) {
  const run = structuredClone(source);
  const last = run.steps.at(-1)!;
  const other = run.rows.find((b) => b.status === "confirmed");
  if (!last.cancelId || !other) throw Error("Control needs one cancellation and one other guest.");
  run.rows.find((b) => b.confirmation_id === last.cancelId)!.status = "confirmed";
  other.status = "cancelled";
  last.cancelId = other.confirmation_id;
  run.slots = inventory(run.rows);
  return run;
}
