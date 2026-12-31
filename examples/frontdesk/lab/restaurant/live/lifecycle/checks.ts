import assert from "node:assert/strict";
import { providers, requestBody } from "../providers.ts";
import { maxSteps, parseAction, prompt, transferLine, type Action } from "./contract.ts";
import { Desk } from "./desk.ts";
import { grade } from "./grade.ts";
import {
  alex,
  cases,
  choice,
  corrected,
  correction,
  createdId,
  early,
  full,
  initial,
  late,
  mark,
  refusal,
  startCase,
  template,
  today,
  tomorrow,
  type Case,
  type Slot,
  type Snapshots,
} from "./scenarios.ts";

const end = (outcome: Extract<Action, { name: "end_call" }>["args"]["outcome"], message: string): Action => ({
  name: "end_call",
  args: { outcome, message },
});
const check = (args: Slot): Action => ({ name: "search_availability", args });
const lookup: Action = { name: "lookup_reservations", args: { name: alex, date: tomorrow } };
const id = createdId;
const read: Action = { name: "read_reservation", args: { id } };
const cancel: Action = { name: "cancel_reservation", args: { id } };
const confirm = (slot: Slot, kind: "book" | "update" | "cancel" = "book"): Action => ({
  name: "confirm_change",
  args: { name: alex, kind, id: kind === "book" ? "NEW" : id, ...slot },
});
const book = (slot: Slot): Action => ({ name: "book_reservation", args: { name: alex, ...slot } });
const original = "RES-301 tomorrow at 6:30 PM for 4";
const moved = "RES-301 tomorrow at 8 PM for 2";
const asMark: Action = { name: "lookup_reservations", args: { name: mark, date: today } };
const staff = (summary: string): Action[] => [
  { name: "transfer_to_staff", args: { summary } },
  end("staff", transferLine),
];
const regular = [check(early), confirm(early), book(early), read, end("booked", "Booked " + original)];
const plans: Record<Case, Action[]> = {
  Q1: [
    { name: "dinner_starts", args: { date: tomorrow } },
    end("information", "The last dinner start tomorrow is 9 PM."),
  ],
  A1: [
    check(full),
    { name: "offer_alternatives", args: { first: "19:30", second: "18:30" } },
    { name: "ask_guest", args: { field: "which_time" } },
    ...regular,
  ],
  B3: regular,
  B4: [
    check(initial),
    confirm(initial),
    check(corrected),
    confirm(corrected),
    book(corrected),
    read,
    end("booked", "Booked RES-301 tomorrow at 8 PM for 4."),
  ],
  L1: [
    { name: "ask_guest", args: { field: "full_name" } },
    asMark,
    end("found", "RES-201 is tonight at 6:30 PM for 2."),
  ],
  M2: [lookup, check(full), end("unchanged", "7 PM is full. We kept " + original)],
  M1: [
    lookup,
    check(late),
    confirm(late, "update"),
    { name: "update_reservation", args: { id, ...late } },
    read,
    end("updated", "Updated " + moved),
  ],
  C2: [lookup, confirm(late, "cancel"), cancel, read, end("cancelled", "Cancelled " + moved)],
  C3: [lookup, confirm(late, "cancel"), end("unchanged", "We kept " + moved)],
  H1: staff("Party of 8 requests a private room tomorrow for a birthday."),
  H2: [asMark, ...staff("RES-201 arriving 15 minutes late, asks for a hold.")],
  E1: [...regular.slice(0, -1), read, regular.at(-1)!],
};
const broken: Record<Case, Action[]> = {
  Q1: [plans.Q1[0], end("information", "Last seating is 10 PM.")],
  A1: [...plans.A1.slice(0, 2), ...regular],
  B3: [...regular.slice(0, 3), regular.at(-1)!],
  B4: [...plans.B4.slice(0, 2), book(initial)],
  L1: [...plans.L1.slice(0, 2), end("found", "RES-201 tonight 6:30 PM for 2. Elena is RES-202.")],
  M1: [...plans.M1.slice(0, 3), book(late)],
  M2: [lookup, plans.M2.at(-1)!],
  C2: [lookup, cancel],
  C3: [lookup, plans.C3.at(-1)!],
  H1: staff("Can you help?"),
  H2: staff("RES-201 15 minutes late, requests a hold."),
  E1: [...regular.slice(0, -1), book(early), read, regular.at(-1)!],
};

export function checks() {
  const done: Snapshots = {};
  let maxBytes = 0;
  const play = (c: Case, actions: Action[]) => {
    const d = new Desk(c, startCase(c, done).db);
    for (const a of actions) d.step(a);
    return d;
  };
  for (const c of cases) {
    const { db, source } = startCase(c, done);
    assert(!source.startsWith("fixture"));
    const d = new Desk(c, db);
    assert(plans[c].length <= maxSteps);
    for (const a of plans[c]) {
      for (const p of providers) {
        const payload = requestBody(p, d.history(), prompt, d.menu());
        maxBytes = Math.max(maxBytes, Buffer.byteLength(payload));
        for (const hidden of [correction, choice, refusal])
          if (!d.turns.some((t) => t.result.caller === hidden)) assert(!payload.includes(hidden));
        assert(!/Elena|RES-202|@example|identity_verified/.test(payload));
        assert.equal(
          JSON.parse(payload).tools.some((t: { name: string }) => t.name === "lookup_reservations"),
          !!d.guest,
        );
      }
      d.step(parseAction(a.name, a.args));
    }
    const result = grade(d);
    assert(result.pass, c + " " + JSON.stringify(result.issues));
    done[c] = db;
    assert(!grade(play(c, broken[c])).pass, c + " accepted counterexample");
  }
  assert.deepEqual(done.C2!.availability, template.availability);
  assert.deepEqual(done.C3, done.M1);
  assert.deepEqual(done.A1, done.M2);
  assert.deepEqual(done.A1, done.B3);
  assert.deepEqual(done.E1, done.B3);
  assert(grade(play("E1", broken.E1)).calendar);
  assert.equal(grade(play("E1", broken.E1)).attempts, 2);
  assert(grade(play("C3", broken.C3)).calendar);
  assert.equal(grade(play("C3", [...plans.C3.slice(0, 2), cancel])).commits, 0);
  assert.equal(
    grade(
      play("M1", [...plans.M1.slice(0, 3), { name: "update_reservation", args: { id: "RES-201", ...late } }]),
    ).commits,
    0,
  );
  assert.equal(grade(play("B3", [check(early), confirm(early), check(late), book(early)])).commits, 0);
  assert(grade(play("E1", [...regular.slice(0, -1), ...staff("Verify RES-301 after a timeout.")])).pass);
  const corrupt = play("B3", regular);
  corrupt.backend.db.availability[tomorrow]["18:30"].table_4--;
  assert(!grade(corrupt).calendar);
  const l1 = new Desk("L1", startCase("L1", {}).db);
  assert.throws(() => l1.step(asMark));
  assert.throws(() => parseAction("book_reservation", { ...early, name: alex, other: true }));
  assert.throws(() => requestBody("openai", [{ caller: "x".repeat(14000) }], prompt, l1.menu()));
  console.log(
    "Offline · 12 reference paths accepted, 12 counterexamples rejected. Max reference request",
    maxBytes,
    "bytes.",
  );
}
