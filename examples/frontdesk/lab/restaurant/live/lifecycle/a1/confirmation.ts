import { Desk } from "../desk.ts";
import type { Action } from "../contract.ts";
import { choice, sameSlot, startCase } from "../scenarios.ts";

export const arms = ["before", "after"] as const;
export type Arm = (typeof arms)[number];

// A quote proves availability only. Desk.confirm still performs identity and consent,
// and Desk.write still requires approval for the exact proposed reservation.
export class A1Desk extends Desk {
  arm: Arm;
  constructor(arm: Arm) {
    super("A1", startCase("A1", {}).db);
    this.arm = arm;
  }

  private offeredSlot(action: Action) {
    if (
      action.name !== "confirm_change" ||
      action.args.kind !== "book" ||
      action.args.id !== "NEW" ||
      this.committed ||
      this.transferred ||
      !this.selected ||
      !this.target ||
      !this.guest ||
      this.turns.at(-1)?.result.caller !== choice ||
      !sameSlot(this.target, action.args) ||
      action.args.name.trim().toLowerCase() !== this.guest.toLowerCase()
    )
      return;

    // Bind to the most recent search and an offer actually presented from it.
    // A later search invalidates that proof. Never turn an unoffered time into a quote.
    const index = this.turns.findLastIndex((t) => t.tool.name === "search_availability");
    if (index < 0) return;
    const { tool, result } = this.turns[index];
    const { date, time, party_size } = action.args;
    if (
      tool.name !== "search_availability" ||
      result.available !== false ||
      tool.args.date !== date ||
      tool.args.party_size !== party_size
    )
      return;
    const presented = this.turns
      .slice(index + 1)
      .some(
        (t) =>
          t.tool.name === "offer_alternatives" &&
          (t.result.caller === "Yes." || t.result.caller === choice) &&
          [t.tool.args.first, t.tool.args.second].includes(time),
      );
    if (!presented) return;

    // This read is internal to confirmation. It consumes no additional model turn.
    const current = this.backend.search_availability(date, time, party_size);
    if (current.available) return current;
  }

  override step(action: Action) {
    const proof = this.arm === "after" && this.offeredSlot(action);
    if (!proof) return super.step(action);
    const previous = this.checked;
    this.checked = proof;
    try {
      return super.step(action);
    } finally {
      this.checked = previous;
    }
  }
}
