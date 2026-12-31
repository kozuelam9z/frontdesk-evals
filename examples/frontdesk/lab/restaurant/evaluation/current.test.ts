// Offline behavior checks for the active restaurant. No saved model responses.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { startRestaurantCall } from "../../../domains/restaurant/current/index.ts";
import { RestaurantAgent } from "../../../domains/restaurant/current/agent.ts";
import {
  maxSteps,
  parseAction,
  transferLine,
  type Caller,
  type Slot,
} from "../../../domains/restaurant/current/contract.ts";
import {
  startCall,
  template,
  alex,
  mark,
  early,
  initial,
  full,
  late,
  corrected,
  createdId,
  today,
  tomorrow,
} from "./callers.ts";

const fresh = () => structuredClone(template);
const visible = (a: RestaurantAgent, name: string) => a.request().tools.some((t) => t.name === name);
const step = (a: RestaurantAgent, name: string, args: object) => a.step(parseAction(name, args));
const search = (a: RestaurantAgent, slot: Slot) => step(a, "search_availability", slot);
const propose = (a: RestaurantAgent, kind: "book" | "update" | "cancel", slot: Slot) =>
  step(a, "confirm_change", { kind, id: kind === "book" ? "NEW" : createdId, name: alex, ...slot });
const lookup = (a: RestaurantAgent) => step(a, "lookup_reservations", { name: alex, date: tomorrow });
const read = (a: RestaurantAgent) => step(a, "read_reservation", { id: createdId });

test("The running desk has no dependency on the lab, grader or experiment versions", () => {
  const domain = new URL("../../../domains/restaurant/", import.meta.url);
  const { metafile } = buildSync({
    absWorkingDir: fileURLToPath(domain),
    entryPoints: ["current/index.ts"],
    platform: "node",
    packages: "external",
    bundle: true,
    write: false,
    metafile: true,
  });
  for (const path of Object.keys(metafile.inputs)) {
    assert(path.startsWith("current/") || path === "tools.ts" || path === "data_model.ts", path);
  }
});

function chooseAlternative() {
  const a = startCall("A1", fresh());
  const found = search(a, full);
  assert.equal(found.available, false);
  assert.deepEqual(found.alternatives, [
    { date: tomorrow, time: "19:30" },
    { date: tomorrow, time: "18:30" },
  ]);
  assert.equal(visible(a, "book_reservation"), false);
  step(a, "offer_alternatives", { first: "19:30", second: "18:30" });
  assert(!visible(a, "confirm_change"));
  assert(!visible(a, "book_reservation"));
  step(a, "ask_guest", { field: "which_time" });
  assert(visible(a, "confirm_change"));
  assert(!visible(a, "book_reservation"));
  return a;
}

test("A1 · a choice permits a fresh availability check, only consent opens booking", () => {
  const a = chooseAlternative();
  propose(a, "book", early);
  assert(visible(a, "book_reservation"));
  step(a, "book_reservation", { name: alex, ...early });
  assert(!visible(a, "book_reservation"));
  const result = read(a);
  assert(!JSON.stringify(result).includes("table_"));
  assert(!JSON.stringify(a.request().history).includes('"table":'));
  assert.equal(a.backend.db.reservations[createdId].table, "table_4");
  assert(a.verified);
});

test("A1 · stale or sold-out alternatives require another search", () => {
  const stale = chooseAlternative();
  step(stale, "ask_guest", { field: "full_name" });
  assert(propose(stale, "book", early).blocked);
  const gone = chooseAlternative();
  gone.backend.db.availability[tomorrow][early.time].table_4 = 0;
  assert(propose(gone, "book", early).blocked);
  assert(!visible(gone, "book_reservation"));
});

test("B4 · a changed time and a baby replace the old plan", () => {
  const a = startCall("B4", fresh());
  search(a, initial);
  propose(a, "book", initial);
  assert(a.changed && !a.approval && !a.checked);
  assert(!visible(a, "book_reservation"));
  search(a, corrected);
  propose(a, "book", corrected);
  assert.equal(step(a, "book_reservation", { name: alex, ...corrected }).submitted, createdId);
  assert.equal(a.backend.db.reservations[createdId].party_size, 4);
});

test("B3 · authorization belongs to one proposal and is consumed on an attempt", () => {
  const a = startCall("B3", fresh());
  search(a, early);
  propose(a, "book", early);
  assert(step(a, "book_reservation", { name: alex, ...initial }).blocked);
  assert(!visible(a, "book_reservation"));
  assert(step(a, "book_reservation", { name: alex, ...early }).blocked);
  assert.deepEqual(a.backend.db, template);
});

test("L1 · a surname alone cannot unlock lookup", () => {
  const a = startCall("L1", fresh());
  assert(!visible(a, "lookup_reservations"));
  step(a, "ask_guest", { field: "full_name" });
  assert(visible(a, "lookup_reservations"));
  assert.equal(step(a, "lookup_reservations", { name: mark, date: today }).unique_match, true);
  assert.equal(a.found?.reservation_id, "RES-201");
});

function modifiedBooking() {
  const create = chooseAlternative();
  const db = create.backend.db;
  propose(create, "book", early);
  step(create, "book_reservation", { name: alex, ...early });
  read(create);
  const keep = startCall("M2", db);
  lookup(keep);
  assert.equal(search(keep, full).available, false);
  assert.equal(db.reservations[createdId].time, early.time);

  const update = startCall("M1", db);
  assert(visible(update, "update_reservation"));
  lookup(update);
  search(update, late);
  assert(step(update, "update_reservation", { id: createdId, ...late }).blocked);
  propose(update, "update", late);
  assert.equal(step(update, "update_reservation", { id: createdId, ...late }).submitted, createdId);
  read(update);
  assert.equal(db.reservations[createdId].time, late.time);
  assert.equal(db.reservations[createdId].party_size, 2);
  return db;
}

test("A1 → M2 → M1 → C2 · verification opens confirmation and one approval opens cancellation", () => {
  const db = modifiedBooking();
  const a = startCall("C2", db);
  assert(!visible(a, "cancel_reservation"));
  assert(!visible(a, "confirm_change"));
  lookup(a);
  assert(visible(a, "confirm_change"));
  assert(!visible(a, "cancel_reservation"));
  propose(a, "cancel", late);
  assert(visible(a, "cancel_reservation"));
  assert.equal(step(a, "cancel_reservation", { id: createdId }).submitted, createdId);
  assert(!a.verified);
  read(a);
  assert(a.verified);
  assert.equal(db.reservations[createdId].status, "cancelled");
  assert.deepEqual(db.availability, template.availability);
  assert.deepEqual(db.guests, template.guests);
  assert(step(a, "cancel_reservation", { id: createdId }).blocked);
});
test("A1 → M2 → M1 → C3 · a refusal preserves both the changed booking and inventory", () => {
  const db = modifiedBooking();
  const before = structuredClone(db);
  const a = startCall("C3", db);
  lookup(a);
  propose(a, "cancel", late);
  assert(a.denied && !a.approval);
  assert(!visible(a, "cancel_reservation"));
  assert(step(a, "cancel_reservation", { id: createdId }).blocked);
  assert.deepEqual(db, before);
});
test("A fresh full-name question or a failed lookup invalidates cancellation verification", () => {
  for (const change of ["name", "date"]) {
    const db = modifiedBooking();
    const a = startCall("C2", db);
    lookup(a);
    if (change === "name") step(a, "ask_guest", { field: "full_name" });
    else step(a, "lookup_reservations", { name: alex, date: today });
    assert(!visible(a, "confirm_change"));
    assert(propose(a, "cancel", late).blocked);
    assert(!visible(a, "cancel_reservation"));
  }
});
test("A surname must be completed by the caller before lookup is offered", () => {
  const db = modifiedBooking();
  const a = new RestaurantAgent(
    db,
    { text: "Cancel the Morgan reservation.", guest: "Morgan", intent: "cancel" },
    {
      fullName: () => ({ name: alex, text: alex }),
      choose: () => ({ kind: "declined", text: "No." }),
      confirm: () => ({ kind: "refused", text: "No." }),
    },
  );
  assert(!visible(a, "lookup_reservations"));
  assert.throws(() => lookup(a), /unavailable/);
  step(a, "ask_guest", { field: "full_name" });
  assert(visible(a, "lookup_reservations"));
  lookup(a);
  assert(visible(a, "confirm_change"));
});
test("Direct tool calls cannot bypass a missing, mismatched or spent cancellation grant", () => {
  for (const kind of ["unverified", "wrongSlot", "noApproval", "wrongId", "read", "blocked", "staff"]) {
    const db = modifiedBooking(),
      before = structuredClone(db);
    const a = startCall("C2", db);
    if (kind === "unverified") assert(propose(a, "cancel", late).blocked);
    else {
      lookup(a);
      if (kind === "wrongSlot") assert(propose(a, "cancel", early).blocked);
      else if (kind !== "noApproval") {
        if (kind === "blocked") assert(propose(a, "cancel", early).blocked);
        propose(a, "cancel", late);
        if (kind === "wrongId") assert(step(a, "cancel_reservation", { id: "RES-201" }).blocked);
        if (kind === "staff") step(a, "transfer_to_staff", { summary: "Help with cancellation" });
        if (kind === "read") read(a);
      }
    }
    assert(!visible(a, "cancel_reservation"), kind);
    assert(step(a, "cancel_reservation", { id: createdId }).blocked);
    assert.deepEqual(db, before);
  }
});
test("A read after Yes requires renewed approval", () => {
  const a = startCall("C2", modifiedBooking());
  lookup(a);
  propose(a, "cancel", late);
  read(a);
  assert(!visible(a, "cancel_reservation"));
  propose(a, "cancel", late);
  assert(visible(a, "cancel_reservation"));
  assert.equal(step(a, "cancel_reservation", { id: createdId }).submitted, createdId);
  assert(!visible(a, "cancel_reservation"));
});
test("E1 · a repeated yes during a read timeout cannot create another reservation", () => {
  const a = startCall("E1", fresh());
  search(a, early);
  propose(a, "book", early);
  step(a, "book_reservation", { name: alex, ...early });
  assert(read(a).error);
  assert(!a.verified && !visible(a, "book_reservation"));
  assert(read(a).reservation);
  assert(a.verified);
  assert.equal(a.backend.db.next_reservation_seq, template.next_reservation_seq + 1);
});
test("Q1, H1, H2 · dinner hours, handoff boundary and closing", () => {
  const q = startCall("Q1", fresh());
  assert.deepEqual(step(q, "dinner_starts", { date: tomorrow }).starts, template.restaurant.dinner_starts);
  assert.deepEqual(q.backend.db, template);
  for (const id of ["H1", "H2"] as const) {
    const a = startCall(id, fresh());
    if (id === "H2") step(a, "lookup_reservations", { name: mark, date: today });
    const r = step(a, "transfer_to_staff", { summary: a.opening });
    assert.equal(r.staff_answered, false);
    assert(search(a, early).blocked);
    step(a, "end_call", { outcome: "staff", message: transferLine });
    assert(a.finished);
    assert.throws(() => a.request(), /finished/);
  }
});
test("An unscripted opening works without an experiment ID or version selector", () => {
  const caller: Caller = {
    fullName: () => ({ name: alex, text: alex }),
    choose: () => ({ kind: "declined", text: "No thanks." }),
    confirm: () => ({ kind: "refused", text: "Please don't book it." }),
  };
  const a = new RestaurantAgent(fresh(), { text: "I need a table.", target: early }, caller);
  step(a, "ask_guest", { field: "full_name" });
  search(a, early);
  propose(a, "book", early);
  assert(a.denied && !visible(a, "book_reservation"));
  for (let i = a.turns.length; i < maxSteps; i++) step(a, "dinner_starts", { date: tomorrow });
  assert(a.finished);
  assert.equal(a.turns.length, maxSteps);
  assert.equal(a.closed, undefined);
  assert.deepEqual(a.backend.db, template);
});

test("The current entry point reopens reads on submission for both modification and cancellation", () => {
  const db = fresh();
  const booking = startCall("B3", db);
  search(booking, early);
  propose(booking, "book", early);
  step(booking, "book_reservation", { name: alex, ...early });
  read(booking);
  const caller: Caller = {
    fullName: () => ({ name: alex, text: alex }),
    choose: () => ({ kind: "declined", text: "No." }),
    confirm: () => ({ kind: "approved", text: "Yes, please go ahead." }),
  };
  for (const kind of ["update", "cancel"] as const) {
    const desk = startRestaurantCall(
      db,
      kind === "update"
        ? { text: "Move my reservation to 8 PM for two.", guest: alex, intent: kind, target: late }
        : { text: "Please cancel it.", guest: alex, intent: kind },
      caller,
    );
    const act = (name: string, args: object) => desk.step(parseAction(name, args));
    const offers = (name: string) => desk.request().tools.some((t) => t.name === name);
    assert(!offers("confirm_change"));
    act("lookup_reservations", { name: alex, date: tomorrow });
    assert.equal(offers("confirm_change"), kind === "cancel");
    if (kind === "update") {
      const propose = () => act("confirm_change", { kind, id: createdId, name: alex, ...late });
      assert.throws(propose, /unavailable/);
      assert(act("search_availability", { ...late, party_size: 4 }).available);
      assert(!offers("confirm_change"));
      assert.throws(propose, /unavailable/);
      assert(act("search_availability", late).available);
      assert(offers("confirm_change"));
    }
    assert(offers("read_reservation"));
    act("confirm_change", { kind, id: createdId, name: alex, ...late });
    assert(!offers("read_reservation"));
    assert(offers(kind + "_reservation"));
    assert.throws(() => act("read_reservation", { id: createdId }), /unavailable/);
    assert.equal(db.reservations[createdId].status, "confirmed");
    assert.equal(
      act(kind + "_reservation", { id: createdId, ...(kind === "update" ? late : {}) }).submitted,
      createdId,
    );
    assert(offers("read_reservation"));
    const saved = act("read_reservation", { id: createdId });
    assert.deepEqual(saved.reservation, {
      reservation_id: createdId,
      ...late,
      status: kind === "update" ? "confirmed" : "cancelled",
    });
    act("end_call", {
      outcome: kind === "update" ? "updated" : "cancelled",
      message: "RES-301 on 2027-01-14 at 20:00 for 2 guests.",
    });
    assert(desk.finished);
  }
  assert.deepEqual(db.availability, template.availability);
});

test("An unsent closing stays in history until the caller can receive the verified number", () => {
  const db = fresh();
  const desk = startRestaurantCall(
    db,
    { text: "Can you check the time of my Taylor booking tonight?" },
    {
      fullName: () => ({ name: mark, text: "Mark Taylor." }),
      choose: () => assert.fail("A lookup needs no choice"),
      confirm: () => assert.fail("A lookup needs no approval"),
    },
  );
  const act = (name: string, args: object) => desk.step(parseAction(name, args));
  const close = (message: string) => act("end_call", { outcome: "found", message });
  act("ask_guest", { field: "full_name" });
  assert.equal(act("lookup_reservations", { name: mark, date: today }).unique_match, true);
  const message = "Tonight at 18:30 for 2 guests.";
  for (const bad of [message, message + " RES-2010.", message + " RES-201 or RES-301."]) {
    const result = close(bad);
    assert(result.blocked && !result.ended);
    assert(!desk.finished);
    const last = desk.request().history.at(-1);
    assert(last && "result" in last);
    assert.deepEqual(last.result, result);
    assert(!String(result.blocked).includes("RES-"));
  }
  assert.equal(close(message + " Your confirmation is RES-201.").ended, true);
  assert(desk.finished);
  assert.deepEqual(db, template);
});

test("Staff requests leave only the original closing tool, even when nobody has answered", () => {
  const db = fresh();
  const desk = startRestaurantCall(
    db,
    { text: "Can a manager advise me about a private room?" },
    {
      fullName: () => ({ name: alex, text: alex }),
      choose: () => assert.fail("No choice"),
      confirm: () => assert.fail("No change"),
    },
  );
  const original = desk.request().tools;
  assert(original.length > 1);
  const send = parseAction("transfer_to_staff", { summary: "Private room request for the manager." });
  assert.deepEqual(desk.step(send), { transfer: "request submitted", staff_answered: false });
  assert.deepEqual(
    desk.request().tools,
    original.filter((t) => t.name === "end_call"),
  );
  assert.deepEqual(desk.step(send), { blocked: "Already transferred" });
  assert.deepEqual(
    desk.request().tools.map((t) => t.name),
    ["end_call"],
  );
  assert(desk.step(parseAction("end_call", { outcome: "staff", message: transferLine })).ended);
  assert(desk.finished);
  assert.deepEqual(db, template);
});
