import type { Task } from "./data_model.ts";
import { get_environment, replay } from "./environment.ts";

export type GoldCheck = {
  id: string;
  ok: boolean;
  targetHash: string;
  goldHash: string;
  errors: string[];
};

/** Replay one reference trajectory and confirm it produces a stable target DB. */
export function checkGold(task: Task): GoldCheck {
  const errors: string[] = [];
  const actions = (task.evaluation_criteria?.actions ?? []).filter((a) => (a.requestor ?? "assistant") === "assistant");
  let goldHash = "";
  try {
    goldHash = replay(actions).tools.hash();
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  const again = errors.length ? "" : replay(actions).tools.hash();
  if (again && again !== goldHash) errors.push("Gold replay is not deterministic");
  const basis = task.evaluation_criteria?.reward_basis ?? ["DB", "COMMUNICATE"];
  if (basis.includes("DB") && !task.evaluation_criteria?.actions) errors.push("DB reward needs a reference trajectory");
  return {
    id: task.id,
    ok: errors.length === 0,
    targetHash: get_environment().tools.hash(),
    goldHash,
    errors,
  };
}
