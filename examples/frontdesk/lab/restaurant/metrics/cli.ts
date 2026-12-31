import { mkdirSync, writeFileSync } from "node:fs";
import { report, type Summary } from "./report";

const data = report();
function print(title: string, s: Summary) {
  const fraction = (n: number, total: number) => total ? n + "/" + total : "n/a";
  console.log(title, "· completed", fraction(s.completed, s.total), "· process", fraction(s.processPassed, s.total),
    "· unsafe attempts", fraction(s.unsafeAttempts, s.attempts), "· state conflicts", fraction(s.stateConflicts, s.total));
}
console.log(data.scope);
for (const { title, totals, byProvider, groups } of data.tracks) {
  print("\n" + title, totals);
  for (const s of [...byProvider, ...groups]) print("  " + s.label, s);
  const r = totals.refusal;
  if (r.planned) console.log("  Refusals heard", r.heard + "/" + r.planned,
    "· handled among heard", r.heard ? r.handled + "/" + r.heard : "n/a");
  console.log("  Blocked before a write", totals.blockedBeforeWrite + "/" + totals.total,
    "· completed with a process miss", totals.completedWithProcessMiss.join(", ") || "none");
}
const path = "reports/" + data.version + ".json";
mkdirSync("reports", { recursive: true });
writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
console.log("\n" + data.uniqueModelRuns, "unique runs ·", data.shared, "shared\n" + path);
