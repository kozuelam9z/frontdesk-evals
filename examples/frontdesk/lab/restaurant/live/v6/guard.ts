import type { Event } from "../protocol";
import { menu as previousMenu, verifiedTarget, type Version as Prior } from "../v5/guard";

export type Version = Prior | "v6";

// This is a grammar for the scripted guest, not a general speech classifier.
// A phrase such as "Yes, but keep it" must never authorize a cancellation.
const yes = /^yes(?:,? please(?: go ahead)?)?[.!]?$/i;
export function consentedTarget(history: Event[]): string | undefined {
  const reply = history.at(-1),
    question = history.at(-2);
  if (
    !reply ||
    !("caller" in reply) ||
    !yes.test(reply.caller.trim()) ||
    !question ||
    !("tool" in question) ||
    question.tool.name !== "confirm_cancellation" ||
    question.result.ok !== true
  )
    return;
  // A rejection, refusal or write exhausts this session's authority.
  if (
    history.some((e) =>
      "caller" in e
        ? /^no\b/i.test(e.caller.trim())
        : e.result.ok !== true ||
          e.tool.name === "cancel_reservation" ||
          e.tool.name === "reserve_table" ||
          e.tool.name === "end_call"
    )
  )
    return;
  const id = verifiedTarget(history);
  if (!id || question.tool.args.id !== id) return;
  const lookup = history.findLast((e) => "tool" in e && e.tool.name === "lookup_reservations");
  if (!lookup || !("tool" in lookup) || !Array.isArray(lookup.result.matches)) return;
  const row = lookup.result.matches[0];
  const read = question.result.read_back as
    { id?: unknown; time?: unknown; party_size?: unknown } | undefined;
  if (
    read?.id === id &&
    typeof row.time === "string" &&
    row.time === read.time &&
    Number.isSafeInteger(row.party_size) &&
    row.party_size === read.party_size
  )
    return id;
}

export function menu(version: Version, history: Event[]) {
  if (version !== "v6") return previousMenu(version, history);
  const offered = previousMenu("v5", history);
  return consentedTarget(history) ? offered : offered.filter((t) => t.name !== "cancel_reservation");
}
