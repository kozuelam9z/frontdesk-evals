import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** Policy, database, and tasks for the restaurant domain. */
export const RESTAURANT_DATA_DIR = join(here, "../../data/domains/restaurant");
export const RESTAURANT_DB_PATH = join(RESTAURANT_DATA_DIR, "db.json");
export const RESTAURANT_POLICY_PATH = join(RESTAURANT_DATA_DIR, "policy.md");
export const RESTAURANT_TASK_SET_PATH = join(RESTAURANT_DATA_DIR, "tasks.json");
export const RESTAURANT_SPLIT_PATH = join(RESTAURANT_DATA_DIR, "split_tasks.json");
