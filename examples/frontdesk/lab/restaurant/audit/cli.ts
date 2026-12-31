import { mkdirSync, writeFileSync } from "node:fs";
import { runAudit } from "./experiment";
const report = runAudit();
console.log("Saved reference text · same trace, two graders · no model calls");
for (const [name, result] of [
  ["Before routing", report.before],
  ["After routing", report.after],
  ["Separate cancellation sandbox", report.sandbox],
] as const) {
  console.log(
    name,
    result.v1 + "/" + result.total,
    "→",
    result.v2 + "/" + result.total,
    "· changed",
    result.changed.join(", ") || "none"
  );
}
console.log("Agent gain under v1 / v2", report.delta.v1, report.delta.v2);
const c = report.controls;
console.log("Injected controls only ·", c.valid, "valid and", c.total - c.valid, "invalid");
for (const v of ["v1", "v2"] as const)
  console.log(
    v,
    c[v].aligned + "/" + c.total,
    "aligned · false accepts",
    c[v].falseAccepts.join(", ") || "none",
    "· false rejects",
    c[v].falseRejects.join(", ") || "none"
  );
const path = "reports/restaurant-audit.json";
mkdirSync("reports", { recursive: true });
writeFileSync(path, JSON.stringify(report, null, 2) + "\n");
console.log(path);
if (c.v2.aligned !== c.total) process.exitCode = 1;
