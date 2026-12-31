import type { Event } from "../protocol";
import { menu as previousMenu, type Version as Prior } from "../v7/change";

export type Version = Prior | "v8";
export const askGuest = {
  v7: "Ask the guest for missing information. Returns their actual reply.",
  v8: 'Ask the guest for one missing detail and wait for their reply. You can use this tool on consecutive turns. For cancellations with multiple matches, ask for missing time and party size with field="time_and_party". If you still have only a surname, call ask_guest with field="full_name" next, even when the table is clear. Then call lookup_reservations with the full name the guest gave.',
} as const;

// V7 still controls the menu, including when the agent can close or write.
export function menu(version: Version, history: Event[]) {
  if (version !== "v8") return previousMenu(version, history);
  const offered = previousMenu("v7", history);
  const ask = offered.filter((t) => t.name === "ask_guest");
  if (ask.length !== 1 || ask[0].description !== askGuest.v7)
    throw Error("Unexpected original ask_guest tool");
  return offered.map((t) => (t.name === "ask_guest" ? { ...t, description: askGuest.v8 } : t));
}
