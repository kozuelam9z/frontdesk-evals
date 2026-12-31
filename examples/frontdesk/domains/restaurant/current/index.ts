// The supported local entry point always applies the current permissions.
// A caller provides observations only. It cannot select an experiment arm.
import type { RestaurantDB } from "../data_model.ts";
import { RestaurantAgent } from "./agent.ts";
import { modificationDesk } from "./availability.ts";
import { completenessDesk } from "./completeness.ts";
import type { Caller, Opening as BaseOpening, Slot } from "./contract.ts";
import { executionDesk } from "./execution.ts";
import { handoffDesk } from "./handoff.ts";

export { parseAction } from "./contract.ts";
export type { Action, Caller } from "./contract.ts";
export type Opening = BaseOpening | (Omit<BaseOpening, "intent"> & { intent: "update"; target: Slot });

export function startRestaurantCall(db: RestaurantDB, opening: Opening, caller: Caller) {
  const { intent, ...facts } = opening;
  const agent = new RestaurantAgent(db, intent === "cancel" ? { ...facts, intent } : facts, caller);
  return applyRestaurantPolicy(agent, intent);
}

// Test callers can inject the same observations and read-timeout adapter into
// the shared engine. Keep the ordering of the current permissions in one place.
export function applyRestaurantPolicy(agent: RestaurantAgent, intent: Opening["intent"]) {
  const desk = intent === "update" ? modificationDesk(agent) : executionDesk(agent);
  return handoffDesk(agent, completenessDesk(agent, desk));
}
