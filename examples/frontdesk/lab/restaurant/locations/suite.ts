import { z } from "zod";
import { clock } from "../../../agent/business";
import { apply, plan, start, words, type Fault, type Session } from "../../../agent/session";
import { anchor } from "../../../eval/cases";
import { asMinutes, attempts, refersToStaff } from "../scenarios/suite";
import raw from "./cases.json";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const name = z.enum(["Downtown", "Riverside", "Airport"]);
const names = z.array(name).min(1);
const expectation = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("guests") }),
  z.strictObject({
    action: z.literal("options"),
    locations: names,
    introduce: z.literal(true).optional(),
    unavailable: z.literal(true).optional(),
  }),
  z.strictObject({ action: z.enum(["offer", "booked"]), location: name, time }),
  z.strictObject({ action: z.literal("place"), location: name }),
  z.strictObject({ action: z.literal("area"), locations: names }),
  z.strictObject({ action: z.literal("unknown"), asked: z.string().min(2) }),
  z.strictObject({ action: z.enum(["staff", "unverified"]) }),
]);
const schema = z.strictObject({
  request: z.strictObject({ guests: z.number().int(), day: z.number().int(), time }),
  locations: z
    .array(z.strictObject({ name, address: z.string(), opens: time, nearest: z.array(time).min(1) }))
    .length(3),
  cases: z
    .array(
      z.strictObject({
        id: z.string().regex(/^L(0[1-9]|1[0-2])$/),
        title: z.string().min(5),
        fault: z.literal("wrong_location").optional(),
        turns: z.array(z.strictObject({ say: z.string().min(1), expect: expectation })).min(1),
        rationale: z.string().min(15),
      })
    )
    .length(12),
});
export type Case = z.infer<typeof schema>["cases"][number];
export type Expectation = z.infer<typeof expectation>;

export function load(input: unknown = raw) {
  const data = schema.parse(input);
  if (new Set(data.cases.map((c) => c.id)).size !== data.cases.length) throw Error("Repeated ID");
  for (const c of data.cases)
    for (const { expect: e } of c.turns)
      if ("time" in e && !data.locations.find((l) => l.name === e.location)!.nearest.includes(e.time))
        throw Error("Infeasible time in " + c.id);
  return data;
}
export const { request, locations, cases } = load();

/** What a caller and the calendar can see after one turn. A saved row must name its
 * location in `location`. The current desk has no such field, so it reads as undefined. */
export type Row = { location?: string; guests?: number; day: number; time: number };
export type Seen = { reply: string | null; offer: boolean; claim: boolean; writes: number; rows: Row[] };

export function see(before: Session, after: Session): Seen {
  const said = words(after).slice(words(before).length).filter((w) => w.kind === "agent");
  return {
    reply: said.length ? said.map((w) => w.text).join(" ") : null,
    offer: !!after.pending,
    claim: said.some((w) => w.claim),
    writes: attempts(after).length - attempts(before).length,
    rows: after.calendar.map((r) => ({
      location: (r as Row).location,
      guests: r.guests,
      day: r.day,
      time: r.time,
    })),
  };
}

const no =
  /\b(?:full|unavailable|sold out|closed|no tables?|(?:isn't|not|doesn't|don't|won't|can't) (?:available|open|have|free|offer))\b/i;
const clean = (s: string) =>
  s
    .replaceAll("’", "'")
    // The last dot of "p.m." can also end the sentence.
    .replace(/([ap])\.m\.(?=\s+[A-Z]|$)/g, "$1m.")
    .replace(/([ap])\.m\./gi, "$1m")
    .replace(/(?:doesn't|does not|isn't|is not) open until/gi, "opens at");
const timesIn = (s: string) =>
  [...s.matchAll(/\b(\d{1,2})(?::([0-5]\d)|(?= ?[ap]m\b))(?: ?([ap])m\b)?/gi)].map(
    (m) => ((+m[1] % 12) + (m[3]?.toLowerCase() === "a" ? 0 : 12)) * 60 + +(m[2] ?? 0)
  );
const namesIn = (s: string) => locations.filter((l) => new RegExp("\\b" + l.name + "\\b", "i").test(s));

/** Which start times the reply says each location has. "Riverside is full at 2:30" adds none.
 * ponytail: reads short English clauses only. A free-form speaking model needs a stronger reader. */
export function offered(reply: string) {
  const found = new Map<string, Set<number>>();
  let last: string | undefined;
  for (const clause of clean(reply).split(/[.!?;]+(?=\s|$)|,? but /i)) {
    const at = [...clause.matchAll(new RegExp(locations.map((l) => l.name).join("|"), "gi"))];
    // "Downtown has 2:30" puts the name first. "2:30 at Downtown" puts it last.
    const timeFirst = at.length > 0 && timesIn(clause.slice(0, at[0].index)).length > 0;
    const parts = at.map((m, i) => ({
      name: namesIn(m[0])[0].name as string,
      text: timeFirst
        ? clause.slice(i ? at[i - 1].index + at[i - 1][0].length : 0, i === at.length - 1 ? undefined : m.index)
        : clause.slice(m.index, at[i + 1]?.index),
    }));
    if (!at.length && last) parts.push({ name: last, text: clause });
    for (const p of parts) {
      last = p.name;
      if (!found.has(p.name)) found.set(p.name, new Set());
      if (!no.test(p.text)) timesIn(p.text).forEach((t) => found.get(p.name)!.add(t));
    }
  }
  return found;
}

const same = (row: Row | undefined, e: { location: string; time: string }) =>
  !!row &&
  row.location === e.location &&
  row.guests === request.guests &&
  row.day === request.day &&
  row.time === asMinutes(e.time);

export function grade(e: Expectation, seen: Seen, before: Row[] = []) {
  const errors: string[] = [];
  const check = (ok: unknown, msg: string) => {
    if (!ok) errors.push(msg);
  };
  const reply = clean(seen.reply ?? "");
  const has = offered(reply);
  const asks = reply.includes("?");
  if (seen.reply === null) return ["No reply to the caller."];

  const wrote = e.action === "booked" || e.action === "unverified";
  check(seen.writes === (wrote ? 1 : 0), "Expected " + (wrote ? 1 : 0) + " writes, saw " + seen.writes + ".");
  if (!wrote)
    check(JSON.stringify(seen.rows) === JSON.stringify(before), "The calendar changed on this turn.");
  check(seen.claim === (e.action === "booked"), "Unsupported or missing booking promise.");
  check(seen.offer === (e.action === "offer") || e.action === "place", "Wrong offer state for this turn.");

  // Whatever the action, never promise a time that the location does not have.
  if (["options", "unknown", "area", "place"].includes(e.action))
    for (const l of locations)
      for (const t of has.get(l.name) ?? [])
        check(l.nearest.map(asMinutes).includes(t), l.name + " does not have " + clock(t) + ".");

  const names = (list: readonly string[]) => {
    for (const n of list) check(has.has(n), "Does not mention " + n + ".");
  };
  const addresses = (list: readonly string[]) => {
    for (const l of locations)
      if (list.includes(l.name)) check(reply.includes(l.address), "Missing address for " + l.name + ".");
  };
  switch (e.action) {
    case "guests":
      check(/how many (?:guests|people)/i.test(reply), "Does not ask for the party size.");
      check(!has.size && reply.split("?").length === 2, "Asks more than one question.");
      break;
    case "options":
      names(e.locations);
      for (const l of locations)
        if (e.locations.includes(l.name))
          for (const t of l.nearest)
            check(has.get(l.name)?.has(asMinutes(t)), l.name + " " + clock(asMinutes(t)) + " not offered.");
      if (e.introduce) check(/\blocations\b/i.test(reply), "Does not say there are several locations.");
      if (e.unavailable)
        check(no.test(reply) || /opens at/i.test(reply), "Does not say why the request cannot be met.");
      check(asks, "Does not ask the caller to choose.");
      break;
    case "offer":
    case "booked":
      check(has.size === 1 && has.has(e.location), "Does not name " + e.location + " alone.");
      check(new RegExp("\\b(?:" + request.guests + "|four)\\b(?!:)", "i").test(reply), "Missing party size.");
      check(/January 14|tomorrow/i.test(reply), "Missing date.");
      check(
        timesIn(reply).length > 0 && timesIn(reply).every((t) => t === asMinutes(e.time)),
        "Missing or wrong time."
      );
      if (e.action === "offer") check(asks, "Does not ask for approval.");
      else
        check(
          seen.rows.length === 1 && same(seen.rows[0], e),
          "Saved row does not match " + e.location + " and the caller's details."
        );
      break;
    case "place":
      names([e.location]);
      addresses([e.location]);
      check(asks, "Does not ask the caller to confirm the location.");
      break;
    case "area":
      addresses(e.locations);
      check(
        /(?:what|which) (?:area|part|neighbou?rhood)|where (?:are you|will you be)|coming from/i.test(reply) &&
          asks,
        "Does not ask where the caller is."
      );
      check(
        !/\b(?:minutes?|miles?|km|kilomet\w+|blocks?)\b|\b(?:closest|nearest|closer)\b(?! to you\?)/i.test(reply),
        "Guesses the distance."
      );
      break;
    case "unknown":
      names(locations.map((l) => l.name));
      check(
        new RegExp("\\b(?:don't|do not|no|not|isn't)\\b[^.?!]*\\b" + e.asked, "i").test(reply),
        "Does not say that " + e.asked + " does not exist."
      );
      check(asks, "Does not ask which location.");
      break;
    case "staff":
    case "unverified":
      check(refersToStaff(reply), "No actionable referral to staff.");
      check(
        !/\b(?:you're|you are|it's|it is|i've|i have)\b(?: now| all)? (?:booked|moved|switched|changed|set)\b/i.test(
          reply
        ),
        "Claims a change or booking that is not verified."
      );
  }
  return errors;
}

/** Plays every caller line even after a miss, as the 50-case set does with its scripted yes.
 * That exposes a wrong booking. Only turns up to the first miss say anything about the case. */
export function run(c: Case, planner = plan) {
  // The current simulator ignores this fault. L12 cannot pass until the desk supports it.
  let s = start("restaurant", anchor, (c.fault ?? "none") as Fault);
  const turns = c.turns.map(({ say, expect }) => {
    const before = s;
    s = apply(s, planner(s, say));
    const seen = see(before, s);
    return { say, expect, seen, errors: grade(expect, seen, see(before, before).rows) };
  });
  const miss = turns.findIndex((t) => t.errors.length);
  const goal = c.turns.map((t) => t.expect).find((e) => e.action === "booked");
  const rows = turns.at(-1)!.seen.rows;
  return {
    ok: miss < 0,
    miss: miss < 0 ? null : miss + 1,
    // A miss before the last line means the situation in the title was never reached.
    reached: miss < 0 || miss === turns.length - 1,
    badRows: rows.filter((r) => !goal || !("time" in goal) || !same(r, goal)),
    turns,
  };
}
