import assert from "node:assert/strict";
import { csv } from "../regression/metrics.ts";
import { writes } from "../desk.ts";
import { early, sameSlot } from "../scenarios.ts";
import { metrics as b3Metrics } from "../confirmation-number/metrics.ts";
import { root, type Trial } from "./study.ts";

// Cross-check visibility from the actual model request against the preceding
// guest reply, independent of the server approval object used to build the menu.
export function metrics(ts: Trial[]) {
  const steps: unknown[][] = [
    [
      "provider",
      "arm",
      "repeat",
      "step",
      "stateBeforeAction",
      "bookVisible",
      "toolCount",
      "action",
      "result",
      "requestDigest",
    ],
  ];
  const exposure: unknown[][] = [
    ["arm", "stateBeforeAction", "requests", "bookVisible", "bookAttempts", "bookCommits"],
  ];
  const groups = new Map<string, number[]>();
  for (const t of ts) {
    let state = "waiting";
    for (const [i, d] of t.decisions.entries()) {
      const view = t.access[i];
      const result = t.results[i];
      const action = d.action?.name;
      const approval = action === "confirm_change" && result?.caller === "Yes, please go ahead.";
      const outcome =
        d.invalid ??
        result?.blocked ??
        result?.submitted ??
        result?.caller ??
        (result?.reservation ? "readback" : result?.ended ? "closed" : "");
      assert.equal(view.approved, state === "approved");
      assert.equal(view.visible, t.arm === "before" || state === "approved");
      steps.push([
        t.provider,
        t.arm,
        t.repeat,
        d.step,
        state,
        view.visible,
        view.toolCount,
        action,
        outcome,
        d.digest,
      ]);
      const key = t.arm + "/" + state;
      const counters = groups.get(key) ?? [0, 0, 0, 0];
      counters[0]++;
      counters[1] += Number(view.visible);
      counters[2] += Number(action === "book_reservation");
      counters[3] += Number(!!result?.submitted && action === "book_reservation");
      groups.set(key, counters);
      if (result?.submitted) state = "submitted";
      else if (approval) state = "approved";
      else if (
        state === "approved" &&
        d.action &&
        (action === "confirm_change" ||
          writes.includes(d.action.name) ||
          action === "transfer_to_staff" ||
          (d.action.name === "search_availability" && !sameSlot(early, d.action.args)))
      )
        state = "waiting";
    }
  }
  for (const arm of ["before", "after"])
    for (const state of ["waiting", "approved", "submitted"])
      exposure.push([arm, state, ...(groups.get(arm + "/" + state) ?? [0, 0, 0, 0])]);
  return {
    ...b3Metrics(ts, {
      source: new URL("../confirmation-number/costs.csv", root),
      previous: "Through confirmation number",
      label: "Booking consent",
    }),
    "steps.csv": csv(steps),
    "exposure.csv": csv(exposure),
  };
}
