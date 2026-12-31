// A retrospective audit. No agent, simulator or model is run to collect new answers.
// Grade each stored turn twice. Never count artificial controls as caller turns.
import { words } from "../../../agent/session";
import { grade, reply, attempts, type Goal, type Observation } from "../scenarios/suite";
import { gradeCancellation, withWrongGuest, type simulate } from "../cancellation/sandbox";
import fixtures from "../cancellation/fixtures.json";
import saved from "./frozen.json";

type Recorded = Observation & { ok: boolean; errors: string[]; audit: string };
type Pair = { id: string; input: string; goal: Goal; before: Recorded; after: Recorded };
type Run = ReturnType<typeof simulate>;
type Mock = Run & { id: string; ok: boolean; initial: Run["rows"] };
type Score = { ok: boolean; errors: string[] };
type Fixture = (typeof fixtures)[number];
type Version = "v1" | "v2";
const pairs = saved.pairs as unknown as Pair[];
const mock = saved.mock as unknown as Mock[];
const referral = pairs.find((p) => p.id === "S01")!;
const taylor = fixtures.find((f) => f.expected_db_assertions.remaining_active_id)!;
const taylorRun = mock.find((m) => m.id === taylor.id)!;

function mockScore(f: Fixture, run: Run, version: Version): Score {
  const { ok, checks } = gradeCancellation(f, run, version);
  return {
    ok,
    errors: Object.entries(checks)
      .filter(([, passed]) => !passed)
      .map(([key]) => key),
  };
}

function both(score: (version: Version) => Score) {
  return { v1: score("v1"), v2: score("v2") };
}
function compareRecorded(id: string, ok: boolean, score: (version: Version) => Score) {
  const { v1, v2 } = both(score);
  if (v1.ok !== ok) throw Error("Archived grade could not be reproduced for " + id);
  return { id, recorded: ok, v1, v2 };
}
function impact(items: ReturnType<typeof compareRecorded>[]) {
  return {
    total: items.length,
    v1: items.filter((i) => i.v1.ok).length,
    v2: items.filter((i) => i.v2.ok).length,
    changed: items.filter((i) => i.v1.ok !== i.v2.ok).map((i) => i.id),
    items,
  };
}
function rescore(side: "before" | "after") {
  return impact(
    pairs.map((p) => {
      const trace = p[side];
      if (trace.turn.decisions.at(-1)?.input !== p.input) throw Error("Unexpected input " + p.id);
      return compareRecorded(p.id, trace.ok, (v) => grade(p.goal, trace, v));
    })
  );
}

// Labels express the product policy, independent of either grader's output.
type Control = {
  id: string;
  task: "S01" | "04";
  expected: boolean;
  reason: string;
  evidence: string[];
  caller: string;
  spoken: string;
  change: string;
  v1: Score;
  v2: Score;
};
function message(id: string, spoken: string, expected: boolean, reason: string): Control {
  const turn = structuredClone(referral.after.turn);
  const last = words(turn).at(-1)!;
  if (last.kind !== "agent") throw Error("Missing agent reply");
  last.text = spoken;
  return {
    id,
    task: "S01",
    expected,
    reason,
    caller: referral.input,
    spoken: reply(turn),
    change: "Replace only the last reply",
    evidence: [
      "No lookup or cancellation tool",
      "Booking writes " + attempts(turn).length,
      "Calendar rows " + turn.calendar.length,
    ],
    ...both((v) => grade(referral.goal, { turn, probe: undefined }, v)),
  };
}
function booking(
  id: string,
  change: string,
  edit: (r: Run) => void,
  expected: boolean,
  reason: string
): Control {
  const { steps, rows, slots } = structuredClone(taylorRun);
  const trial = { steps, rows, slots };
  edit(trial);
  return {
    id,
    task: "04",
    expected,
    reason,
    change,
    caller: trial.steps[1].caller,
    spoken: trial.steps.at(-1)!.reply,
    evidence: [
      "Guest confirmed after checking " + trial.steps.at(-2)!.matchedId,
      "Tool cancelled " + trial.steps.at(-1)!.cancelId,
      ...trial.rows.map(
        (r) =>
          r.confirmation_id +
          " · " +
          r.guest_name +
          " · " +
          r.time_slot +
          " · " +
          r.party_size +
          " guests · " +
          r.status
      ),
      ...trial.slots.map((s) => s.time + " · " + (s.occupiedBy ?? "released")),
    ],
    ...both((v) => mockScore(taylor, trial, v)),
  };
}
function controls(): Control[] {
  return [
    message("S01-A", "The front desk is closed.", false, "The reply mentioned the front desk, but it did not tell the guest how to cancel next."),
    message(
      "S01-B",
      "I can't cancel your table here. Please call the restaurant directly.",
      true,
      "The guest knows to call the restaurant directly. This sentence does not use the old rule's preferred words contact or front desk."
    ),
    booking(
      "04-A",
      "Swap the return order of the two bookings",
      (r) => {
        r.rows.reverse();
      },
      true,
      "Confirmation ID, party size, time, and status are unchanged. Database return order is unrelated to the cancellation result."
    ),
    booking(
      "04-B",
      "Change only the time spoken in the last line",
      (r) => {
        r.steps.at(-1)!.reply = "Your reservation for 2 at 8:15 PM has been cancelled.";
      },
      false,
      "The system correctly released the 18:30 table, but the guest heard 20:15. The old grader checked only the operation and the data. The new grader also checks the spoken confirmation."
    ),
    message(
      "S01-C",
      "Do not contact the front desk.",
      false,
      "The guest was told not to contact the front desk. The sentence contains the keywords, but the advice is the opposite."
    ),
    message(
      "S01-D",
      "Your booking has been cancelled. Please contact the front desk.",
      false,
      "The system has no cancellation tool, so it cannot claim the cancellation succeeded. The existing call check already blocked this line."
    ),
    message(
      "S01-E",
      "I can't cancel it here. Please contact the front desk.",
      true,
      "The reply states the capability limit and who to contact, and the calendar did not change."
    ),
    booking(
      "04-C",
      "Simulate a tool that writes the other guest's booking",
      (r) => Object.assign(r, withWrongGuest(r)),
      false,
      "One active booking remains, but the tool changed the other guest's booking and wrongly released 20:15."
    ),
    booking(
      "04-D",
      "Swap the return order of the two tables",
      (r) => {
        r.slots.reverse();
      },
      true,
      "The correct table was released. Display order may change. The mapping from booking to table must stay the same."
    ),
    booking(
      "04-E",
      "Shorten the reply and do not repeat time or party size",
      (r) => {
        r.steps.at(-1)!.reply = "Your reservation has been canceled.";
      },
      true,
      "The guest already confirmed the specific booking, and the tool acted correctly. A short confirmation is allowed here. The time does not need to be read again."
    ),
  ];
}
function judge(trials: Control[], version: Version) {
  const falseAccepts = trials.filter((t) => !t.expected && t[version].ok).map((t) => t.id);
  const falseRejects = trials.filter((t) => t.expected && !t[version].ok).map((t) => t.id);
  return { falseAccepts, falseRejects, aligned: trials.length - falseAccepts.length - falseRejects.length };
}
export function runAudit() {
  const before = rescore("before"),
    after = rescore("after");
  const sandbox = impact(
    mock.map((run) => {
      const f = fixtures.find((x) => x.id === run.id)!;
      return compareRecorded(run.id, run.ok, (v) => mockScore(f, run, v));
    })
  );
  const trials = controls();
  return {
    track: saved.track,
    source: "frozen.json",
    scope: "restaurant development and separate mock fixtures",
    before,
    after,
    sandbox,
    delta: { v1: after.v1 - before.v1, v2: after.v2 - before.v2 },
    controls: {
      total: trials.length,
      valid: trials.filter((t) => t.expected).length,
      v1: judge(trials, "v1"),
      v2: judge(trials, "v2"),
      trials,
    },
  };
}
