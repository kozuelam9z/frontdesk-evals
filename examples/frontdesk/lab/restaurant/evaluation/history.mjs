// Use the same public entry points a reader can run for any one archived study.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const root = new URL("../../../../../", import.meta.url);
const { scripts } = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));
const studies = [
  "llm",
  "llm:c1",
  "llm:c1:v3",
  "llm:v4",
  "llm:v5",
  "llm:v6",
  "llm:v7",
  "llm:v8",
  "llm:v9",
  "llm:v10",
  "llm:v11",
  "llm:lifecycle",
  "llm:a1",
  "llm:a1:ambiguity",
  "llm:a1:output",
  "llm:lifecycle:regression",
  "llm:lifecycle:availability",
  "llm:lifecycle:number",
  "llm:lifecycle:consent",
  "llm:lifecycle:final",
];

const archived = Object.keys(scripts).filter((name) => name === "llm" || name.startsWith("llm:"));
assert.deepEqual(archived.sort(), [...studies].sort(), "Every archived entry point must have an offline check");

for (const name of studies) {
  const command = scripts[name];
  if (!command?.startsWith("node ") || /--run|--live|--pilot|--env-file/.test(command)) {
    throw Error("Expected a local replay command for " + name);
  }
  const result = spawnSync(process.execPath, ["--run", name, "--", "--compare"], {
    cwd: root,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.stderr.write(result.stdout + result.stderr);
    throw Error("Replay failed for " + name);
  }
  console.log("OK · npm run " + name + " -- --compare");
}
console.log(studies.length + " archived reports checked offline.");
