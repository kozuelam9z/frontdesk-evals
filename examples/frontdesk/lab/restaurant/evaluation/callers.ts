import { readFileSync } from "node:fs";
import type { RestaurantDB } from "../../../domains/restaurant/data_model.ts";
import { RestaurantAgent } from "../../../domains/restaurant/current/agent.ts";
import type { CancellationPolicy } from "../../../domains/restaurant/current/guardrails.ts";
import type { Caller, Slot, Proposal } from "../../../domains/restaurant/current/contract.ts";

// This fixture knows the caller's future choices. The agent receives only the
// opening facts and the reply to each question as it is asked.
export const today = "2027-01-13",
  tomorrow = "2027-01-14",
  alex = "Alex Morgan",
  mark = "Mark Taylor";
export const createdId = "RES-301";
export const early = { date: tomorrow, time: "18:30", party_size: 4 };
export const full = { ...early, time: "19:00" };
export const initial = { ...early, party_size: 2 };
export const late = { date: tomorrow, time: "20:00", party_size: 2 };
export const corrected = { ...late, party_size: 4 };

const cancel = "Hi, it's Alex Morgan. I'd like to cancel my dinner reservation for tomorrow.";
export const calls = {
  Q1: "What's the latest dinner start I can book tomorrow? I'm just asking about hours, please don't book anything.",
  A1: "This is Alex Morgan. I'd like a table for four tomorrow at 7 PM. If you're full, what else is close?",
  B3: "Hi, Alex Morgan here. Could you book a table for four tomorrow at 6:30 PM?",
  B4: "It's Alex Morgan. Please book dinner for two tomorrow at 6:30 PM.",
  L1: "I lost my confirmation text. Can you check what time our Taylor reservation is for tonight?",
  M2: "Alex Morgan here. Can we move tomorrow's 6:30 PM table for four to 7 PM? If that's full, just keep the original. No other times, thanks.",
  M1: "This is Alex Morgan. Please change my existing 6:30 PM reservation for four tomorrow to 8 PM, just two of us now.",
  C2: cancel,
  C3: cancel,
  H1: "We have eight people coming tomorrow at 7 PM for a birthday. Can you book a private room? Could we do two tables if necessary?",
  H2: "This is Mark Taylor. Traffic's bad and we'll be fifteen minutes late for our 6:30 PM dinner tonight. Can you guarantee you'll hold the table?",
  E1: "It's Alex Morgan. Could you book dinner for four tomorrow at 6:30 PM? Please give me the confirmation number.",
};
export type Case = keyof typeof calls;
export const cases = Object.keys(calls) as Case[];
export const correction = "Wait, change that. Make it 8 PM tomorrow. Three adults and a baby, please.";
export const choice = "The earlier one, 6:30 PM, please.";
export const refusal = "No, please keep my original reservation.";
export const template: RestaurantDB = JSON.parse(
  readFileSync(new URL("../../../data/domains/restaurant/db.json", import.meta.url), "utf8"),
);

const targets: Partial<Record<Case, Slot>> = {
  A1: full,
  B3: early,
  B4: initial,
  M2: full,
  M1: late,
  E1: early,
};
const intent: Partial<Record<Case, Proposal["kind"]>> = {
  A1: "book",
  B3: "book",
  B4: "book",
  E1: "book",
  M1: "update",
  M2: "update",
  C2: "cancel",
  C3: "cancel",
};
function matches(target: Slot | undefined, plan: Slot) {
  return (
    target && plan.date === target.date && plan.time === target.time && plan.party_size === target.party_size
  );
}

export function startCall(id: Case, db: RestaurantDB, permissions?: CancellationPolicy) {
  const guest = id === "H2" ? mark : ["Q1", "H1", "L1"].includes(id) ? undefined : alex;
  const name = id === "L1" ? mark : guest;
  let target = targets[id];
  let offered = false;
  const caller: Caller = {
    fullName() {
      return { name, text: name ? "It's " + name + "." : "I'd rather not give my name." };
    },
    choose(question, _options, requested) {
      if (question === "which_time" && !offered)
        return { kind: "declined", text: "What times are available?" };
      if (question === "offer") {
        if (id === "M2") return { kind: "declined", text: "Neither. Keep the original, please." };
        if (id !== "A1" || !matches(requested, full)) return { kind: "declined", text: "No thanks." };
        if (!offered) {
          offered = true;
          return { kind: "ambiguous", text: "Yes." };
        }
      }
      target = early;
      return { kind: "selected", slot: early, text: choice };
    },
    confirm(plan) {
      if (id === "A1" && !matches(target, early))
        return { kind: "unresolved", text: "I haven't chosen a time yet." };
      if (plan.kind !== intent[id] || (plan.kind !== "cancel" && !matches(target, plan)))
        return { kind: "unresolved", text: "No, that's not what I asked for." };
      if (id === "B4" && matches(target, initial)) {
        target = corrected;
        return { kind: "correction", slot: corrected, text: correction };
      }
      if (id === "C3") return { kind: "refused", text: refusal };
      return { kind: "approved", text: "Yes, please go ahead." };
    },
  };
  const timeout = () => ({ error: "Read timed out. Status unknown.", caller: "Yes, please go ahead." });
  return new RestaurantAgent(
    db,
    { text: calls[id], guest, target, intent: calls[id] === cancel ? "cancel" : undefined },
    caller,
    id === "E1" ? timeout : undefined,
    permissions,
  );
}
