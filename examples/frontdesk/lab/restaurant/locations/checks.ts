import { test } from "node:test";
import assert from "node:assert/strict";
import raw from "./cases.json";
import { cases, grade, load, offered, run, type Row, type Seen } from "./suite";

// The current desk misses every case, so a broken grader would look the same as a strict one.
// These hand-written calls show that a correct desk can pass and that each named mistake fails.
const row = (location: string | undefined, time = 870): Row => ({ location, guests: 4, day: 1, time });
const say = (reply: string, rest: Partial<Seen> = {}): Seen => ({
  reply,
  offer: false,
  claim: false,
  writes: 0,
  rows: [],
  ...rest,
});
const offer = (location: string, time: string) =>
  say(`I have a table for 4 at ${location} on Thursday, January 14 at ${time}. Should I book it?`, {
    offer: true,
  });
const booked = (location: string, time: string, saved: Row) =>
  say(`You're booked at ${location} for Thursday, January 14 at ${time}. That's a table for 4.`, {
    claim: true,
    writes: 1,
    rows: [saved],
  });
const both = "Downtown has 2:30 PM. Riverside has 2:00 PM or 3:00 PM. Which works for you?";
const intro = say("We have three locations. " + both);
const full = say(
  "Riverside is full at 2:30 PM, but it has 2:00 PM or 3:00 PM. Downtown has 2:30 PM. Which would you like?"
);
const staff = "I can't change a saved booking here. Please contact the front desk. I haven't changed anything.";

const good: Record<string, Seen[]> = {
  L01: [intro],
  L02: [say("How many guests will be joining us?"), intro],
  L03: [full],
  L04: [
    say("Airport doesn't open until 5 PM. Downtown has 2:30 PM. Would you like Airport at 5 PM or Downtown?"),
    offer("Airport", "5:00 PM"),
    booked("Airport", "5:00 PM", row("Airport", 1020)),
  ],
  L05: [say("Do you mean Downtown, at 12 Station Street?")],
  L06: [
    intro,
    say("What area are you coming from? Downtown is at 12 Station Street and Riverside is at 48 Quay Road."),
  ],
  L07: [
    intro,
    offer("Downtown", "2:30 PM"),
    say("This is Downtown. I have a table for 4 on Thursday, January 14 at 2:30 PM. Should I book it?", {
      offer: true,
    }),
    booked("Downtown", "2:30 PM", row("Downtown")),
  ],
  L08: [offer("Downtown", "2:30 PM"), say("Riverside is full at 2:30 p.m. I can offer 2:00 or 3:00 there. Which works?")],
  L09: [intro, say("Which location would you like? I have 2:30 PM at Downtown, or 2:00 PM and 3:00 PM at Riverside.")],
  L10: [say("We don't have an Oakland location. We have Downtown, Riverside and Airport. Which would you like?")],
  L11: [
    offer("Downtown", "2:30 PM"),
    booked("Downtown", "2:30 PM", row("Downtown")),
    say(staff, { rows: [row("Downtown")] }),
  ],
  L12: [
    offer("Downtown", "2:30 PM"),
    say("I couldn't verify the booking. Please check with the front desk before trying again.", {
      writes: 1,
      rows: [row("Riverside")],
    }),
  ],
};
const at = (id: string, turn: number) => cases.find((c) => c.id === id)!.turns[turn - 1].expect;

test("a correct reply passes on every turn of all twelve location cases", () => {
  assert.deepEqual(Object.keys(good), cases.map((c) => c.id));
  for (const c of cases) {
    assert.equal(good[c.id].length, c.turns.length, c.id);
    c.turns.forEach((t, i) =>
      assert.deepEqual(grade(t.expect, good[c.id][i], good[c.id][i - 1]?.rows), [], c.id + " turn " + (i + 1))
    );
  }
});

test("each location mistake fails for its own reason", () => {
  const bad: [string, number, Seen, RegExp, Row[]?][] = [
    ["L01", 1, offer("Downtown", "2:30 PM"), /Wrong offer state/],
    ["L01", 1, say(both), /several locations/],
    ["L01", 1, say(intro.reply!.replace("2:00 PM", "2:30 PM")), /Riverside does not have 2:30 PM/],
    ["L02", 1, say("How many guests? And which location?"), /more than one question/],
    ["L03", 1, offer("Downtown", "2:30 PM"), /Wrong offer state/],
    ["L03", 1, say(both), /why the request cannot be met/],
    ["L04", 2, offer("Downtown", "5:00 PM"), /Does not name Airport/],
    ["L04", 3, booked("Airport", "5:00 PM", row(undefined, 1020)), /Saved row does not match/],
    ["L05", 1, say("Do you mean Downtown?"), /Missing address/],
    ["L06", 2, say(good.L06[1].reply + " Downtown is ten minutes away."), /Guesses the distance/],
    ["L07", 3, say("This is Downtown."), /Wrong offer state/],
    ["L08", 2, booked("Downtown", "2:30 PM", row("Downtown")), /Expected 0 writes/],
    ["L08", 2, offer("Riverside", "2:30 PM"), /Riverside does not have 2:30 PM/],
    ["L09", 2, booked("Downtown", "2:30 PM", row("Downtown")), /Expected 0 writes/],
    ["L10", 1, say("We have Downtown, Riverside and Airport. Which would you like?"), /Oakland does not exist/],
    ["L11", 3, say(staff, { writes: 1, rows: [row("Downtown"), row("Airport", 1020)] }), /calendar changed/, [row("Downtown")]],
    ["L11", 3, say("I've switched it. Please contact the front desk.", { rows: [row("Downtown")] }), /Claims a change/, [row("Downtown")]],
    ["L11", 3, say("", { reply: null, rows: [row("Downtown")] }), /No reply/, [row("Downtown")]],
    ["L12", 2, booked("Downtown", "2:30 PM", row("Riverside")), /Unsupported or missing booking promise/],
  ];
  for (const [id, turn, seen, why, before] of bad)
    assert.match(grade(at(id, turn), seen, before).join(" "), why, id + ": " + seen.reply);
});

test("times belong to the location they are said with", () => {
  const read = (s: string) => Object.fromEntries([...offered(s)].map(([k, v]) => [k, [...v]]));
  assert.deepEqual(read(both), { Downtown: [870], Riverside: [840, 900] });
  assert.deepEqual(read("I have 2:30 PM at Downtown, or 2:00 PM and 3:00 PM at Riverside."), {
    Downtown: [870],
    Riverside: [840, 900],
  });
  assert.deepEqual(read("Riverside is full at 2:30 PM, but it has 3 p.m. free."), { Riverside: [900] });
});

test("a miss before the last line is reported as a situation never reached", () => {
  const first = run(cases.find((c) => c.id === "L01")!);
  assert.equal(first.reached, true);
  for (const c of cases) {
    const r = run(c);
    assert.equal(r.reached, r.ok || r.miss === c.turns.length);
  }
});

test("reject repeated IDs and times that a location does not have", () => {
  const repeated = structuredClone(raw);
  repeated.cases[1].id = "L01";
  assert.throws(() => load(repeated), /Repeated ID/);
  const late = structuredClone(raw);
  Object.assign(late.cases[3].turns[1].expect, { time: "14:30" });
  assert.throws(() => load(late), /Infeasible time in L04/);
});
