import type { Event } from "../protocol";
import { tools } from "../protocol";
import { describeLookup } from "../c1/change";

export type Version = "v3" | "v4";
const baseline = describeLookup(tools);
const restricted = baseline.filter((t) => t.name !== "lookup_reservations");

// Deliberately narrow grammar for the scripted English phone calls. Only
// caller events can supply a name. A question, result or tool argument cannot.
const person = /^[\p{Lu}][\p{L}'’-]*(?:\s+[\p{Lu}][\p{L}'’-]*){0,3}$/u;
function plausible(s: string | undefined) {
  return (
    !!s &&
    person.test(s) &&
    !/\b(?:I|No|Yes|Tonight|Reservation|Table|Guest|Unknown|PM|AM|Please|Cancel|Two|Four|My|Name)\b/i.test(
      s
    )
  );
}
export function heardName(history: Event[]) {
  return history.some((event, i) => {
    if (!("caller" in event)) return false;
    const line = event.caller.trim();
    const introduced = /\b(?:this is|my name is|under)\s+([^,.!?]+)/i.exec(line);
    const surname = /\bthe\s+([\p{L}'’-]+)\s+reservation\b/iu.exec(line);
    if (plausible(introduced?.[1]) || plausible(surname?.[1])) return true;
    const last = history[i - 1];
    return (
      !!last &&
      "tool" in last &&
      last.tool.name === "ask_guest" &&
      last.tool.args.field === "full_name" &&
      last.result.ok === true &&
      plausible(line.replace(/[.!]$/, ""))
    );
  });
}
export function menu(version: Version, history: Event[]) {
  return version === "v4" && !heardName(history) ? restricted : baseline;
}
