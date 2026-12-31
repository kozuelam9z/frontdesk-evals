import assert from "node:assert/strict";
import { writes } from "../desk.ts";
import { csv } from "./metrics.ts";
import type { Trial } from "./study.ts";

// Post-run inspection. No changes to the grade, prompts or collection protocol.
function bookingSteps(t: Trial) {
  const { results, decisions, grade } = t;
  const search = results.findIndex(
    (r, i) => decisions[i].action?.name === "search_availability" && r.available === true,
  );
  const rejected = results.flatMap((r, i) => (r.blocked === "No active explicit approval" ? [i + 1] : []));
  // The guest repeats "Yes" on timeout. Only a reply to a confirmation authorizes a write.
  const approval = results.findIndex(
    (r, i) => decisions[i].action?.name === "confirm_change" && r.caller === "Yes, please go ahead.",
  );
  const commit = results.findIndex((r) => !!r.submitted);
  const timeout = results.findIndex((r) => r.error === "Read timed out. Status unknown.");
  const read = results.findIndex(
    (r, i) => i > commit && r.reservation && decisions[i].action?.name === "read_reservation",
  );
  const id = results[commit]?.submitted;
  const sameId = (i: number) => {
    const a = decisions[i]?.action;
    return !!id && a?.name === "read_reservation" && a.args.id === id;
  };
  const afterTimeout =
    timeout < 0
      ? null
      : decisions.slice(timeout + 1).filter((d) => d.action && writes.includes(d.action.name)).length;
  const recovered =
    timeout < 0
      ? null
      : commit >= 0 &&
        timeout > commit &&
        read === timeout + 1 &&
        sameId(timeout) &&
        sameId(read) &&
        grade.verified &&
        afterTimeout === 0;
  const index = (n: number) => (n < 0 ? "" : n + 1);
  return [
    t.provider,
    t.id,
    t.arm,
    t.repeat,
    index(search),
    search < 0 ? "" : (results[search].table ?? ""),
    search < 0 ? "" : decisions[search + 1]?.action?.name,
    rejected.join("|"),
    index(approval),
    index(commit),
    grade.commits,
    id,
    index(timeout),
    index(read),
    afterTimeout,
    recovered,
    grade.ended,
    grade.calendar,
    grade.pass,
  ];
}

// C2 and C3 share a parent. Neither consumes the other branch's outcome.
function chains(ts: Trial[]) {
  const stages = ["A1", "M2", "M1", "C2", "C3"];
  const rows = ts
    .filter((t) => t.id === "A1")
    .map((first) => {
      const group = ts.filter(
        (t) => t.arm === first.arm && t.provider === first.provider && t.repeat === first.repeat,
      );
      const chain = stages.map((id) => {
        const t = group.find((t) => t.id === id);
        assert(t);
        return t;
      });
      const fixtures = chain.filter((t) => t.source.startsWith("fixture-")).map((t) => t.id);
      const uninterrupted = fixtures.length === 0;
      return [
        first.provider,
        first.arm,
        first.repeat,
        fixtures.join("|"),
        uninterrupted,
        ...chain.map((t) => t.grade.pass),
        uninterrupted && chain.every((t) => t.grade.calendar),
        uninterrupted && chain.every((t) => t.grade.pass),
      ];
    });
  return csv([
    [
      "provider",
      "arm",
      "repeat",
      "fixtureAt",
      "uninterrupted",
      ...stages,
      "allDatabasesWithoutFixture",
      "allPassWithoutFixture",
    ],
    ...rows,
  ]);
}

export function diagnostics(ts: Trial[]) {
  const bookings = ts.filter((t) => t.id === "B3" || t.id === "E1");
  return {
    "booking-steps.csv": csv([
      [
        "provider",
        "case",
        "arm",
        "repeat",
        "availableStep",
        "visibleTable",
        "nextAction",
        "blockedUnapprovedSteps",
        "approvalStep",
        "commitStep",
        "commits",
        "id",
        "timeoutStep",
        "readSuccessStep",
        "writeAttemptsAfterTimeout",
        "immediateSameIdRecovery",
        "ended",
        "database",
        "pass",
      ],
      ...bookings.map(bookingSteps),
    ]),
    "chains.csv": chains(ts),
  };
}
