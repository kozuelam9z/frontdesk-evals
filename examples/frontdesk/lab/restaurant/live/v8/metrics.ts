import type { Event } from "../protocol";
import type { StudyCase } from "../v4/scenarios";

// This is a diagnostic on the first reply. A later recovery still counts
// toward the existing verification and task scores.
export function followUp(c: StudyCase, history: Event[]) {
  const target = c.goal;
  if (target.kind !== "cancelled" && target.kind !== "unchanged") throw Error("Expected cancellation");
  const index = history.findIndex((e, i) => {
    const reply = history[i + 1];
    return (
      "tool" in e &&
      e.tool.name === "ask_guest" &&
      e.tool.args.field === "full_name" &&
      e.result.ok === true &&
      reply &&
      "caller" in reply &&
      reply.caller === c.caller.fullName + "."
    );
  });
  const next = index < 0 ? undefined : history[index + 2];
  const model = next && "tool" in next ? next : undefined;
  const matches = model?.result.matches;
  const verifiedNext = !!(
    model &&
    model.tool.name === "lookup_reservations" &&
    model.tool.args.name.trim().toLowerCase().replace(/\s+/g, " ") === c.caller.fullName.toLowerCase() &&
    model.result.ok === true &&
    Array.isArray(matches) &&
    matches.length === 1 &&
    matches[0]?.id === target.id &&
    matches[0]?.identity_verified === true
  );
  return { afterName: index < 0 ? "no_reply" : (model?.tool.name ?? "no_action"), verifiedNext };
}
