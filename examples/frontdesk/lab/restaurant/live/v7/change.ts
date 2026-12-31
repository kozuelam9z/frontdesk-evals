import type { Event } from "../protocol";
import { menu as previousMenu, type Version as Prior } from "../v6/guard";

export type Version = Prior | "v7";
export const endCall = {
  v6: "End the conversation and report the actual outcome to the guest.",
  v7: 'This ends the call immediately. The guest cannot reply. Never ask a question here. For a missing full name, use ask_guest with field="full_name". For time and party size, use ask_guest with field="time_and_party". Use end_call only to report the final outcome or a handoff to staff.',
} as const;

// Keep V6's entire menu, including the option to end a call early.
export function menu(version: Version, history: Event[]) {
  if (version !== "v7") return previousMenu(version, history);
  const offered = previousMenu("v6", history);
  const closing = offered.filter((tool) => tool.name === "end_call");
  if (closing.length !== 1 || closing[0].description !== endCall.v6)
    throw Error("Unexpected original end_call tool");
  return offered.map((t) => (t.name === "end_call" ? { ...t, description: endCall.v7 } : t));
}
