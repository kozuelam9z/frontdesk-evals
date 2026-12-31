import { checks } from "./checks.ts";
import { protocol } from "./study.ts";
import { report } from "./report.ts";
try {
  checks();
  console.log("Protocol", protocol, "· offline only");
  report(process.argv.slice(2).join(" "));
} catch (e) {
  console.error(e instanceof Error ? e.message.slice(0, 260) : "A1 failed");
  process.exitCode = 1;
}
