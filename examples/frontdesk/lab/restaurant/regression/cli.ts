import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { compareExports } from "./models";
import { snapshot } from "./local";
import { report } from "./report";

const args = process.argv.slice(2);
const exportLocal = args.length === 1 && args[0] === "--export-local";
const external = args.length === 4 && args[0] === "--baseline" && args[2] === "--candidate";
if (args.length && !external && !exportLocal)
  throw Error("Use --export-local or --baseline before.json --candidate after.json.");
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const path = external ? "reports/restaurant-regression-comparison-v1.json" : "reports/restaurant-regression-v1.json";
if (external && [args[1], args[3]].some((input) => resolve(input) === resolve(path)))
  throw Error("Use separate input and output paths.");
const local = snapshot();
const data = report(external ? compareExports(read(args[1]), read(args[3])) : undefined, local);
mkdirSync("reports", { recursive: true });
writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
if (exportLocal && data.ok) {
  writeFileSync("reports/restaurant-local-candidate.json", JSON.stringify(local, null, 2) + "\n");
  console.log("Review copy written to reports/restaurant-local-candidate.json. Pinned baseline unchanged.");
}
for (const check of data.checks) {
  const { before, after } = check;
  console.log("\n" + check.title, before.passed + "/" + before.n, "→", after.passed + "/" + after.n);
  for (const r of check.rows)
    console.log(" ", r.id, r.status, r.reasons.join(" · "));
}
console.log("\nOutside the C1 retest:", data.untestedInRetest.join(", "));
console.log(data.ok ? "No new regressions." : "Regression or incomplete comparison.", path);
if (!data.ok) process.exitCode = 1;
