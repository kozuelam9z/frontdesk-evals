import { mkdirSync, writeFileSync } from "node:fs";
import { report } from "./report";

const data = report();
console.log(data.scope);
const percent = (p: number) => Number((100 * p).toFixed(1)) + "%";
for (const track of data.tracks) {
  console.log("\n" + track.title + " · " + track.n + " repeats per case · pass@k / pass^k");
  for (const group of track.groups) {
    console.log(group.provider, group.version, "·", group.cases.map((c) => c.caseId).join(", "));
    for (const criterion of ["task", "process"] as const) {
      const pairs = group[criterion]?.map((s) => "k=" + s.k + " " + percent(s.passAtK) + "/" + percent(s.passHatK));
      console.log("  " + criterion, pairs?.join("  ") ?? "pending review");
    }
    for (const c of group.cases) {
      const missed = c.runs.filter((r) => !r.task || r.process !== "pass");
      if (missed.length) console.log("  " + c.caseId + " · task", c.task[0].any + "/" + track.n,
        "· process", c.process ? c.process[0].any + "/" + track.n : "pending",
        "· inspect", missed.map((r) => r.id).join(", "));
    }
  }
}
const path = "reports/" + data.version + ".json";
mkdirSync("reports", { recursive: true });
writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
console.log("\n" + data.uniqueModelRuns, "unique runs ·", data.shared, "shared\n" + path);
