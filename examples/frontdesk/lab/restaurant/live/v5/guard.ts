import type { Event } from "../protocol";
import { menu as previousMenu, type Version as PreviousVersion } from "../v4/guard";

export type Version = PreviousVersion | "v5";

// Trust only the restaurant's latest lookup, never a name or ID claimed by
// the model. A new full-name question invalidates the previous match.
export function verifiedTarget(history: Event[]): string | undefined {
  const last = history.findLast(
    (e) =>
      "tool" in e &&
      (e.tool.name === "lookup_reservations" ||
        (e.tool.name === "ask_guest" && e.tool.args.field === "full_name"))
  );
  if (
    !last ||
    !("tool" in last) ||
    last.tool.name !== "lookup_reservations" ||
    last.result.ok !== true ||
    last.tool.args.name.trim().split(/\s+/).length < 2
  )
    return;
  const matches = last.result.matches;
  if (!Array.isArray(matches) || matches.length !== 1) return;
  const match = matches[0];
  if (match?.identity_verified === true && typeof match.id === "string" && match.id.trim()) return match.id;
}

export function menu(version: Version, history: Event[]) {
  if (version !== "v5") return previousMenu(version, history);
  const offered = previousMenu("v4", history);
  return verifiedTarget(history) ? offered : offered.filter((tool) => tool.name !== "confirm_cancellation");
}
