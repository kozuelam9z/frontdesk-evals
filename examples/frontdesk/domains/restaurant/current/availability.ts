import type { RestaurantAgent } from "./agent.ts";
import type { Action } from "./contract.ts";
import { executionDesk } from "./execution.ts";
import { sameSlot } from "./guardrails.ts";

// A successful search for another date, time or party never proves this move.
// The engine clears the last search when an accepted proposal is corrected.
export function availableTarget(a: RestaurantAgent) {
  return Boolean(a.target && a.checked?.available && sameSlot(a.checked, a.target));
}

// The caller adapter routes explicit changes of an existing reservation here.
// Preserve the other menus, including the post-approval read rule.
export function modificationDesk(a: RestaurantAgent) {
  const desk = executionDesk(a);
  return {
    get finished() {
      return desk.finished;
    },
    request() {
      const input = desk.request();
      if (availableTarget(a)) return input;
      return { ...input, tools: input.tools.filter((t) => t.name !== "confirm_change") };
    },
    step(action: Action) {
      if (action.name === "confirm_change" && !availableTarget(a)) throw Error("Tool unavailable");
      return desk.step(action);
    },
  };
}
