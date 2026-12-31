import { readFileSync } from "node:fs";
import { cloneDb, type Environment, type RestaurantDB, type Task } from "./data_model.ts";
import { RestaurantToolkit } from "./tools.ts";
import {
  RESTAURANT_DB_PATH,
  RESTAURANT_POLICY_PATH,
  RESTAURANT_SPLIT_PATH,
  RESTAURANT_TASK_SET_PATH,
} from "./utils.ts";

const load = <T>(path: string): T => JSON.parse(readFileSync(path, "utf8")) as T;

export function loadDb(path = RESTAURANT_DB_PATH): RestaurantDB {
  return load<RestaurantDB>(path);
}

export function get_environment(db?: RestaurantDB, policy?: string): Environment {
  const next = db ? cloneDb(db) : loadDb();
  return {
    domain_name: "restaurant",
    policy: policy ?? readFileSync(RESTAURANT_POLICY_PATH, "utf8"),
    db: next,
    tools: new RestaurantToolkit(next),
  };
}

export function get_tasks_split(): Record<string, string[]> {
  return load<Record<string, string[]>>(RESTAURANT_SPLIT_PATH);
}

export function get_tasks(task_split_name: string | null = "base"): Task[] {
  const tasks = load<Task[]>(RESTAURANT_TASK_SET_PATH);
  if (task_split_name === null) return tasks;
  const splits = get_tasks_split();
  const ids = splits[task_split_name];
  if (!ids) throw new Error(`Invalid task split name: ${task_split_name}. Valid splits are: ${Object.keys(splits)}`);
  return tasks.filter((task) => ids.includes(task.id));
}

export function replay(actions: Array<{ name: string; arguments: Record<string, unknown> }>, db?: RestaurantDB) {
  const env = get_environment(db);
  for (const action of actions) env.tools.call(action.name, action.arguments);
  return env;
}
