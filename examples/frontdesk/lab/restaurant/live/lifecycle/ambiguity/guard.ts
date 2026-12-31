import { A1Desk, type Arm } from "../a1/confirmation.ts";
import type { Action } from "../contract.ts";

// Arm refers to the new ambiguity experiment. Both desks keep the previous
// study's improved confirmation behavior, including its inventory recheck.
export class ChoiceDesk extends A1Desk {
  condition: Arm;
  constructor(condition: Arm) {
    super("after");
    this.condition = condition;
  }

  get awaitingChoice() {
    return this.offered && !this.selected;
  }

  options(condition: Arm) {
    const tools = super.menu();
    return condition === "after" && this.awaitingChoice
      ? tools.filter((t) => t.name !== "confirm_change")
      : tools;
  }

  override menu() {
    return this.options(this.condition);
  }

  override step(tool: Action) {
    // Also fail closed if an unadvertised request reaches the executor.
    if (!this.closed && tool.name === "confirm_change" && this.condition === "after" && this.awaitingChoice) {
      const result = { blocked: "The guest has not selected a time." };
      this.turns.push({ tool, result });
      return result;
    }
    return super.step(tool);
  }
}
