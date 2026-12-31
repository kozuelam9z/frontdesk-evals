import { mkdirSync, writeFileSync } from "node:fs";
import { report } from "./report";

const result = report();
for (const track of result.tracks) {
  console.log("\n" + track.title + " · failed " + track.failed + "/" + track.total +
    " · review " + track.review + " · passed " + track.passed);
  for (const { key, label, count } of track.categories) {
    if (key === "pass") continue;
    const ids = track.entries.filter((e) => e.category === key).map((e) => e.id);
    console.log("  " + count + " · " + label + " · " + ids.join(", "));
  }
}
const path = "reports/restaurant-failures.json";
mkdirSync("reports", { recursive: true });
writeFileSync(path, JSON.stringify(result, null, 2) + "\n");
console.log("\nUnique model runs after deduping: " + result.uniqueModelRuns + ". Shared across the two model groups: " + result.shared + ".\n" + path);
