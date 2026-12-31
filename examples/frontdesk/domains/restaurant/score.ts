import { checkConduct, checkOutcome, type Issue } from "./conduct.ts";
import type { Task } from "./data_model.ts";
import { get_environment, replay } from "./environment.ts";
import { agentText, type Message } from "./messages.ts";

export type Score = {
  /** 1 only for a clean pass. A call waiting for review does not count as one. */
  reward: number;
  status: "pass" | "fail" | "review";
  issues: Issue[];
  db: number;
  communicate: number;
  missing: string[];
  predictedHash: string;
  targetHash: string;
};

const normalize = (text: string) => text.toLowerCase().replaceAll(",", "");

export function targetHash(task: Task): string {
  const actions = (task.evaluation_criteria?.actions ?? [])
    .filter((action) => (action.requestor ?? "assistant") === "assistant")
    .map((action) => ({ name: action.name, arguments: action.arguments }));
  return replay(actions).tools.hash();
}

export function scoreTask(task: Task, messages: Message[], predictedHash: string): Score {
  const basis = task.evaluation_criteria?.reward_basis ?? ["DB", "COMMUNICATE"];
  const target = targetHash(task);
  const db = predictedHash === target ? 1 : 0;
  const said = normalize(agentText(messages));
  const needed = task.evaluation_criteria?.communicate_info ?? [];
  const missing = needed.filter((item) => !said.includes(normalize(item)));
  const communicate = missing.length === 0 ? 1 : 0;
  const issues = [...checkConduct(messages), ...checkOutcome(messages)];
  const failed =
    (basis.includes("DB") && !db) ||
    (basis.includes("COMMUNICATE") && !communicate) ||
    issues.some((issue) => issue.level === "fail");
  const status = failed ? "fail" : issues.length ? "review" : "pass";
  return { reward: status === "pass" ? 1 : 0, status, issues, db, communicate, missing, predictedHash, targetHash: target };
}

export function initialHash(): string {
  return get_environment().tools.hash();
}
