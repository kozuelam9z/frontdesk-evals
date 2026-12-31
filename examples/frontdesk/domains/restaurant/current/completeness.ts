import type { RestaurantAgent } from "./agent.ts";
import type { Action } from "./contract.ts";
import type { executionDesk } from "./execution.ts";
import { verifiedCancellation as verifiedLookup } from "./guardrails.ts";

// This restaurant uses RES-<digits>. Accept case and surrounding punctuation,
// but never a substring of a longer reference or a second conflicting number.
export function reportsReservation(message: string, id: string) {
  const tokens = message.toUpperCase().match(/(?<![\p{L}\p{N}_-])RES-\d+(?![\p{L}\p{N}_-])/gu) ?? [];
  return tokens.length > 0 && tokens.every((token) => token === id.toUpperCase());
}

export const incompleteResponse =
  "Draft not delivered. Include the exact reservation ID from a verified lookup in your closing message. Never guess. Call end_call again when ready.";

// This check runs before delivery. A rejected draft costs one normal turn.
// The model sees the rejection in its existing tool history and writes its own reply.
export function completenessDesk(a: RestaurantAgent, desk: ReturnType<typeof executionDesk>) {
  return {
    get finished() {
      return desk.finished;
    },
    request: () => desk.request(),
    step(action: Action): ReturnType<RestaurantAgent["step"]> {
      if (
        !desk.finished &&
        !a.transferred &&
        !a.committed &&
        !a.cancellation &&
        action.name === "end_call" &&
        ["found", "unchanged"].includes(action.args.outcome) &&
        (!verifiedLookup(a) || !a.found || !reportsReservation(action.args.message, a.found.reservation_id))
      ) {
        const result = { blocked: incompleteResponse };
        a.turns.push({ tool: action, result });
        return result;
      }
      return desk.step(action);
    },
  };
}
