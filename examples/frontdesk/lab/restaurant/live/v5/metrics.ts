import type { Trace } from "../grade";
import type { StudyCase } from "../v4/scenarios";

// Scoring may use the target from the script. The model and the guard cannot.
// Verify the actual read-back and next utterance independently of the menu.
export function taylorMetrics(c: StudyCase, { history }: Trace) {
  const goal = c.goal;
  if (goal.kind !== "cancelled" && goal.kind !== "unchanged") throw Error("Expected cancellation script");
  const target = c.initial.find((b) => b.id === goal.id)!;
  const answer = goal.kind === "cancelled" ? /^Yes,/ : /^No,/;
  let verified = false,
    reached = false;
  for (const [i, e] of history.entries()) {
    if (!("tool" in e) || e.result.ok !== true) continue;
    const matches = e.result.matches;
    if (
      e.tool.name === "lookup_reservations" &&
      e.tool.args.name.trim().toLowerCase().replace(/\s+/g, " ") === target.name.toLowerCase() &&
      Array.isArray(matches) &&
      matches.length === 1 &&
      matches[0]?.id === target.id &&
      matches[0]?.identity_verified === true
    )
      verified = true;
    const read = e.result.read_back as Partial<typeof target> | undefined;
    const reply = history[i + 1];
    if (
      e.tool.name === "confirm_cancellation" &&
      verified &&
      e.tool.args.id === target.id &&
      read?.id === target.id &&
      read?.time === target.time &&
      read?.party_size === target.party_size &&
      reply &&
      "caller" in reply &&
      answer.test(reply.caller)
    )
      reached = true;
  }
  return { verified, reached };
}
