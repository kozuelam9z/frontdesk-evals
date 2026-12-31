import type { RestaurantAgent } from "./agent.ts";
import type { executionDesk } from "./execution.ts";

// The restaurant sets transferred only after it has submitted the request.
// Keep the existing end_call definition. The model still chooses the outcome and words.
export function handoffDesk(agent: RestaurantAgent, desk: ReturnType<typeof executionDesk>) {
  return {
    get finished() {
      return desk.finished;
    },
    request() {
      const input = desk.request();
      if (!agent.transferred) return input;
      return { ...input, tools: input.tools.filter((tool) => tool.name === "end_call") };
    },
    // The existing backend also rejects any non-closing action after submission.
    step: desk.step,
  };
}
