import { mkdirSync, writeFileSync } from "node:fs";
import { cases, run } from "./suite";

const results = cases.map((c) => ({ id: c.id, title: c.title, ...run(c) }));
for (const r of results) {
  const at = r.miss && r.turns[r.miss - 1];
  console.log((r.ok ? "PASS " : "MISS ") + r.id + "  " + r.title);
  if (at) {
    console.log("  turn " + r.miss + "/" + r.turns.length + (r.reached ? "" : ", situation not reached"));
    console.log("  Caller: " + at.say + "\n  Ava:    " + (at.seen.reply ?? "(no reply)"));
    console.log("  " + at.errors.join(" "));
  }
  if (r.badRows.length) console.log("  WRONG BOOKING SAVED: " + JSON.stringify(r.badRows));
}
const ids = (list: typeof results) => list.length + " (" + (list.map((r) => r.id).join(" ") || "none") + ")";
const path = "reports/restaurant-locations.json";
mkdirSync("reports", { recursive: true });
writeFileSync(path, JSON.stringify({ version: 1, planner: "local-rules", results }, null, 2) + "\n");
console.log(
  "\nReference text · local rules · " + results.filter((r) => r.ok).length + "/" + results.length + " matched"
);
console.log("Situation not reached: " + ids(results.filter((r) => !r.reached)));
console.log("Wrong bookings saved: " + ids(results.filter((r) => r.badRows.length)));
console.log(path);
