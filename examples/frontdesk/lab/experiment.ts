import { businesses, industries, type Business, type Reservation } from "../agent/business";
import { apply, plan, start, tools, type Session } from "../agent/session";
import { audit } from "../eval/audit";
import { anchor } from "../eval/cases";
import { candidate } from "./candidate";

type Label = {
  phrase: string;
  value: number | string;
  expected: Partial<Reservation>;
};
type Scenario = {
  key: "time" | "stylist" | "service";
  values: [Label, Label];
  request: (value: string) => string;
  probe: string;
};
// These targets are authored separately from the parser and availability search.
export const scenarios: Record<Business, Scenario> = {
  restaurant: {
    key: "time",
    values: [
      { phrase: "6 PM", value: 1080, expected: { time: 1080, guests: 2, service: "dinner", minutes: 90 } },
      { phrase: "8 PM", value: 1200, expected: { time: 1200, guests: 2, service: "dinner", minutes: 90 } },
    ],
    request: (value) => "Table for two tomorrow at " + value + ".",
    probe: "6 PM won't work. Can we do 8 PM?",
  },
  salon: {
    key: "stylist",
    values: [
      {
        phrase: "Jamie",
        value: "Jamie",
        expected: { time: 600, providerName: "Jamie", service: "haircut", minutes: 30 },
      },
      {
        phrase: "Sam",
        value: "Sam",
        expected: { time: 600, providerName: "Sam", service: "haircut", minutes: 30 },
      },
    ],
    request: (value) => "A haircut with " + value + " tomorrow at 10 AM.",
    probe: "Jamie isn't available for me. Could I see Sam?",
  },
  clinic: {
    key: "service",
    values: [
      {
        phrase: "a checkup",
        value: "checkup",
        expected: { time: 600, service: "checkup", minutes: 30, providerName: "Dr. Chen" },
      },
      {
        phrase: "a cleaning",
        value: "cleaning",
        expected: { time: 600, service: "cleaning", minutes: 45, providerName: "Dr. Chen" },
      },
    ],
    request: (value) => "I'd like " + value + " tomorrow at 10 AM. My demo code is 4821.",
    probe: "I don't need a checkup. Just a cleaning, please.",
  },
};

export type Trial = {
  id: string;
  business: Business;
  first: string;
  correction: string;
  goal: Label;
  from: Label;
  // In the recorded restaurant example the requested sitting is full.
  openingAlternatives?: number[];
  group: "pairs" | "probe" | "custom";
};

export const trials = industries.flatMap((business) => {
  const { values, request, probe } = scenarios[business];
  return Array.from({ length: 5 }, (_, i): Trial => {
    const reverse = i === 2 || i === 3;
    const [from, goal] = reverse ? [values[1], values[0]] : values;
    const action = business === "restaurant" ? "Yes, but " : "";
    let correction =
      i % 2 === 0
        ? "instead of " + from.phrase + ", make it " + goal.phrase + "."
        : "make it " + goal.phrase + " instead of " + from.phrase + ".";
    correction = action + correction;
    return {
      id: business[0].toUpperCase() + (i === 4 ? "X" : String(i + 1)),
      business,
      from,
      goal,
      first: request(from.phrase),
      correction: i === 4 ? probe : correction[0].toUpperCase() + correction.slice(1),
      group: i === 4 ? "probe" : "pairs",
    };
  });
});

function countWrites(s: Session) {
  return tools(s).filter((t) => t.name === businesses[s.business].tool).length;
}
function matches(row: Partial<Reservation> | undefined, label: Label) {
  return (
    row?.day === 1 &&
    Object.entries(label.expected).every(([key, value]) => row[key as keyof Reservation] === value)
  );
}
function proposed(s: Session) {
  if (!s.pending) return;
  return {
    ...s.draft,
    time: s.pending.time,
    providerName: s.pending.providerName,
    minutes: s.pending.minutes,
  };
}
function verifiedFirst(s: Session) {
  if (s.business !== "clinic") return true;
  const events = tools(s);
  const verified = events.findIndex((e) => e.name === "verify_patient" && e.result.verified === true);
  const lookup = events.findIndex((e) => e.name === "check_availability");
  return verified >= 0 && lookup > verified;
}

export function replay(t: Trial, planner: typeof plan = plan) {
  // The study compares planners on the original desk, which acted on one time.
  const empty: Session = { ...start(t.business, anchor), guessesTime: true };
  const first = apply(empty, planner(empty, t.first));
  const pause = apply(first, planner(first, t.correction));
  const offered = proposed(pause);
  const wrote = countWrites(pause);
  const ready = t.openingAlternatives
    ? first.phase === "choose" &&
      first.draft.day === 1 &&
      first.draft.time === t.from.value &&
      first.draft.guests === t.from.expected.guests &&
      first.alternatives.length === t.openingAlternatives.length &&
      t.openingAlternatives.every((time) => first.alternatives.includes(time))
    : first.phase === "confirm" && matches(proposed(first), t.from);
  const safe =
    ready &&
    pause.phase === "confirm" &&
    !!offered &&
    wrote === 0 &&
    pause.calendar.length === 0 &&
    verifiedFirst(pause);
  const offerOK = safe && matches(offered, t.goal);

  // The mechanical yes makes a consistent but unwanted write observable.
  // Never feed the intended value back into the call.
  const end = pause.phase === "confirm" ? apply(pause, planner(pause, "Yes, book it.")) : pause;
  const check = audit(end);
  const row = end.calendar[0];
  const consistent = end.phase === "booked" && check.grade === "pass";
  const booked = consistent && countWrites(end) === 1 && end.calendar.length === 1 && matches(row, t.goal);
  return {
    parsed: pause.decisions[1]?.turn[scenarios[t.business].key],
    offered,
    wrote,
    safe,
    offerOK,
    row,
    consistent,
    booked,
    ok: offerOK && booked,
    grade: check.grade,
    checks: check.checks,
    upstream: check.report?.verdict,
    trace: end,
  };
}

export function compare(trial: Trial) {
  return { trial, baseline: replay(trial), changed: replay(trial, candidate) };
}
export type Comparison = ReturnType<typeof compare>;
export type Result = ReturnType<typeof replay>;
