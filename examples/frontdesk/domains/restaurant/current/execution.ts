import type { RestaurantAgent } from "./agent.ts";
import type { Action } from "./contract.ts";
import { immediateCancellation } from "./guardrails.ts";

// Derive the state from the restaurant's events. The caller's words alone
// never establish a submission, and an expired grant cannot block reading.
export function executionState(a: RestaurantAgent) {
  if (a.closed) return "closed";
  if (a.transferred) return "transferred";
  if (a.committed) return a.verified ? "verified" : "submitted";
  if (a.denied) return "declined";
  const p = a.approval;
  if (!p || p.kind === "book") return "idle";
  if (!a.found || a.found.reservation_id !== p.id) return "expired";
  if (p.kind === "cancel" && !immediateCancellation(a)) return "expired";
  return "approved";
}

// A model-facing adapter. Keep the original engine and the historical
// request encoder intact so the baseline can still be replayed exactly.
export function executionDesk(a: RestaurantAgent) {
  return {
    get finished() {
      return a.finished;
    },
    request() {
      const input = a.request();
      if (executionState(a) !== "approved") return input;
      return { ...input, tools: input.tools.filter((t) => t.name !== "read_reservation") };
    },
    step(tool: Action) {
      if (tool.name === "read_reservation" && executionState(a) === "approved")
        throw Error("Tool unavailable");
      return a.step(tool);
    },
  };
}
