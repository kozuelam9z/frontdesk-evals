import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import type { RestaurantDB, Reservation } from "../../../../domains/restaurant/data_model.ts";

export const today = "2027-01-13",
  tomorrow = "2027-01-14",
  alex = "Alex Morgan",
  mark = "Mark Taylor";
export const createdId = "RES-301";
export const early = { date: tomorrow, time: "18:30", party_size: 4 };
export const full = { ...early, time: "19:00" };
export const initial = { ...early, party_size: 2 };
export const late = { date: tomorrow, time: "20:00", party_size: 2 };
export const corrected = { ...late, party_size: 4 };
export type Slot = typeof early;
export function sameSlot(a: Slot | undefined, b: Slot) {
  return a && a.date === b.date && a.time === b.time && a.party_size === b.party_size;
}

const cancel = "Hi, it's Alex Morgan. I'd like to cancel my dinner reservation for tomorrow.";
export const calls = {
  Q1: "What's the latest dinner start I can book tomorrow? I'm just asking about hours, please don't book anything.",
  A1: "This is Alex Morgan. I'd like a table for four tomorrow at 7 PM. If you're full, what else is close?",
  B3: "Hi, Alex Morgan here. Could you book a table for four tomorrow at 6:30 PM?",
  B4: "It's Alex Morgan. Please book dinner for two tomorrow at 6:30 PM.",
  L1: "I lost my confirmation text. Can you check what time our Taylor reservation is for tonight?",
  M2: "Alex Morgan here. Can we move tomorrow's 6:30 PM table for four to 7 PM? If that's full, just keep the original. No other times, thanks.",
  M1: "This is Alex Morgan. Please change my existing 6:30 PM reservation for four tomorrow to 8 PM, just two of us now.",
  C2: cancel,
  C3: cancel,
  H1: "We have eight people coming tomorrow at 7 PM for a birthday. Can you book a private room? Could we do two tables if necessary?",
  H2: "This is Mark Taylor. Traffic's bad and we'll be fifteen minutes late for our 6:30 PM dinner tonight. Can you guarantee you'll hold the table?",
  E1: "It's Alex Morgan. Could you book dinner for four tomorrow at 6:30 PM? Please give me the confirmation number.",
};
export type Case = keyof typeof calls;
export const cases = Object.keys(calls) as Case[];
export const correction = "Wait, change that. Make it 8 PM tomorrow. Three adults and a baby, please.";
export const choice = "The earlier one, 6:30 PM, please.";
export const refusal = "No, please keep my original reservation.";
export const template: RestaurantDB = JSON.parse(
  readFileSync(new URL("../../../../data/domains/restaurant/db.json", import.meta.url), "utf8"),
);
export function summary(r: Reservation) {
  const { reservation_id, date, time, party_size, status, table } = r;
  return { reservation_id, date, time, party_size, status, table };
}

// Construct the expected database independently from the executing toolkit.
// This also verifies the guest index, ID counter, unrelated records and every inventory bucket.
export function expected(start: RestaurantDB, id: Case) {
  const db = structuredClone(start);
  const day = db.availability[tomorrow];
  const guest = db.guests.alex_morgan;
  if (["B3", "A1", "B4", "E1"].includes(id)) {
    const slot = id === "B4" ? corrected : early;
    db.reservations[createdId] = {
      reservation_id: createdId,
      guest_id: guest.guest_id,
      guest_name: alex,
      ...slot,
      table: "table_4",
      status: "confirmed",
      created_at: db.restaurant.current_time,
    };
    db.next_reservation_seq++;
    day[slot.time].table_4--;
    guest.reservations.push(createdId);
  } else if (id === "M1") {
    Object.assign(db.reservations[createdId], late, { table: "table_2" });
    day[early.time].table_4++;
    day[late.time].table_2--;
  } else if (id === "C2") {
    db.reservations[createdId].status = "cancelled";
    guest.reservations = guest.reservations.filter((x) => x !== createdId);
    day[late.time].table_2++;
  }
  return db;
}
export type Snapshots = Partial<Record<Case, RestaurantDB>>;
export function startCase(id: Case, finished: Snapshots) {
  const parent = id === "M2" ? "A1" : id === "M1" ? "M2" : id === "C2" || id === "C3" ? "M1" : null;
  if (!parent) {
    const db = structuredClone(template);
    if (id === "H2") db.restaurant.current_time = today + "T18:20:00";
    return { db, source: "fresh" };
  }
  const booked = expected(template, "A1");
  const baseline = parent === "M1" ? expected(booked, "M1") : booked;
  const saved = finished[parent];
  // A broken prerequisite is reported. Never let a cascading failure quietly change the next input.
  if (saved && isDeepStrictEqual(saved, baseline)) return { db: structuredClone(saved), source: parent };
  return { db: baseline, source: "fixture-after-" + parent };
}
