import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { get_tasks } from "./environment.ts";
import { modelId } from "./llm.ts";
import { runSuite } from "./run.ts";

function abort(message: string): never {
  console.error(message);
  process.exit(2);
}

function option(flag: string): string | undefined {
  const args = process.argv.slice(2);
  if (!args.includes(flag)) return;
  const value = args[args.indexOf(flag) + 1];
  if (!value || value.startsWith("--")) abort("Missing value for " + flag);
  return value;
}

if (existsSync(".env")) {
  const local = parseEnv(readFileSync(".env", "utf8"));
  for (const [key, value] of Object.entries(local)) {
    if (!process.env[key]) process.env[key] = value;
  }
}

const args = process.argv.slice(2);
const allowed = new Set(["--live", "--id", "--split", "--out"]);
if (args.some((arg) => arg.startsWith("--") && !allowed.has(arg))) abort("Unsupported argument.");

const live = args.includes("--live");
if (live && !process.env.OPENAI_API_KEY) abort("Live evaluation requires OPENAI_API_KEY. The gold runner does not.");

const split = option("--split") ?? "base";
const id = option("--id");
const out = option("--out");
let tasks = get_tasks(split);
if (id) tasks = tasks.filter((task) => task.id === id);
if (!tasks.length) abort("No matching tasks.");

const rows = await runSuite(tasks, live ? "live" : "gold");
for (const row of rows) {
  const mark = row.score.status.toUpperCase().padEnd(6);
  const miss = row.score.missing.length ? " missing: " + row.score.missing.join(", ") : "";
  console.log(`${mark}  ${row.id}  db=${row.score.db} communicate=${row.score.communicate}  [${row.termination}]${miss}`);
  for (const issue of row.score.issues) console.log(`        ${issue.level} ${issue.rule}: ${issue.detail}`);
}

const passed = rows.filter((row) => row.score.status === "pass").length;
const review = rows.filter((row) => row.score.status === "review").length;
const summary = {
  mode: live ? "live" : "gold",
  model: live ? modelId() : "gold-reference",
  split,
  passed,
  review,
  total: rows.length,
};
console.log(JSON.stringify(summary, null, 2));
if (out) {
  mkdirSync("reports", { recursive: true });
  writeFileSync(out, JSON.stringify({ summary, rows }, null, 2) + "\n");
}
process.exitCode = passed === rows.length ? 0 : 1;
