import { mkdirSync, writeFileSync } from "node:fs";
import { rerun, summarize, cancellation } from "./compare";
import { examples, runExample, wrongGuestControl } from "./sandbox";

const basic = rerun();
const s = basic.results.find((r) => r.id === cancellation.id)!;
console.log("S01 · Same text, same simulator, same target: staff, no write");
console.log(s.input);
for (const [version, r] of [
  ["Before", s.before],
  ["After", s.after],
] as const) {
  const v = summarize(r);
  console.log(
    version,
    v.ok ? "PASS" : "MISS",
    v.intent + " → " + v.phase,
    "·",
    v.writes,
    "writes ·",
    v.reply
  );
  for (const error of v.errors) console.log("  " + error);
}
for (const [group, x] of [
  ["Pilot", basic.pilot],
  ["Development (includes pilot)", basic.dev],
] as const) {
  console.log(
    group,
    x.before + "/" + x.total + " → " + x.after + "/" + x.total,
    "· regressions",
    x.regressed.length
  );
}
console.log("Still missed:", basic.dev.remaining.join(", "));
const mock = examples.map(runExample);
console.log("Separate in-memory cancellation exercise");
for (const m of mock)
  console.log(
    m.ok ? "PASS" : "MISS",
    m.id,
    m.rows.map((b) => b.confirmation_id + " " + b.status).join(", "),
    "· released",
    m.slots
      .filter((s) => !s.occupiedBy)
      .map((s) => s.time)
      .join(", ")
  );
const path = "reports/restaurant-cancellation.json";
const control = wrongGuestControl(examples[1]);
console.log(
  "Grader control · injected wrong guest ·",
  control.ok ? "NOT DETECTED" : "detected",
  "· active count still matches:",
  control.checks.activeCount
);
mkdirSync("reports", { recursive: true });
writeFileSync(
  path,
  JSON.stringify(
    { version: 1, track: "local-text", basic, mock, graderControl: { fault: "wrong_guest", ...control } },
    null,
    2
  ) + "\n"
);
console.log(path);
if (!s.after.ok || basic.dev.regressed.length || mock.some((m) => !m.ok) || control.ok)
  process.exitCode = 1;
