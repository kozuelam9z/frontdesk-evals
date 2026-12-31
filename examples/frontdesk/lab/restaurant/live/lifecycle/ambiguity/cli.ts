import { checks } from "./checks.ts";
import { protocol } from "./study.ts";
import { report } from "./report.ts";
try {
  checks();
  console.log("Protocol", protocol, "· offline only");
  report(process.argv.slice(2).join(" "));
} catch (err) {
  console.error(err instanceof Error ? err.message.slice(0, 250) : "A1 ambiguity check failed");
  process.exitCode = 1;
}
