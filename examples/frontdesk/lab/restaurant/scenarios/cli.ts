import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { available } from "../../../agent/business";
import { words } from "../../../agent/session";
import { anchor } from "../../../eval/cases";
import {
  asMinutes,
  attempts,
  counts,
  evaluate,
  loadCases,
  reply,
  setup,
  sources,
  stage,
} from "./suite";

const dir = "examples/frontdesk/lab/restaurant/scenarios/";
const [mode = "--dev", ...extra] = process.argv.slice(2);
assert.ok(
  ["--pilot", "--dev", "--check", "--script"].includes(mode) && !extra.length,
  "Choose --pilot, --dev, --check or --script."
);
const dev = loadCases(JSON.parse(readFileSync(dir + "development.json", "utf8")), "development");
const seen = new Set<string>();
for (const c of dev) {
  const key = c.utterance.toLowerCase().replace(/[^a-z0-9]/g, "");
  assert.ok(!seen.has(key), "Duplicate utterance " + c.id);
  seen.add(key);
  setup(c);
  const e = c.expected;
  if ("time" in e && e.time && e.day && e.guests) {
    const t = asMinutes(e.time);
    const slots = available(
      "restaurant",
      { guests: e.guests, day: e.day, time: t, service: "dinner" },
      anchor
    );
    if (e.action === "alternatives") {
      assert.ok(!slots.some((s) => s.time === t), c.id);
      assert.deepEqual(
        slots.slice(0, 2).map((s) => s.time),
        e.options.map(asMinutes),
        c.id
      );
    } else
      assert.ok(
        slots.some((s) => s.time === t),
        "Infeasible time " + c.id
      );
  }
}
const usedSources = new Set(dev.flatMap((c) => c.sources));
for (const source of Object.values(sources)) assert.equal(new URL(source.url).protocol, "https:");

// Derive the public recording sheet from the same ten inputs as the simulator.
function script() {
  const header = ["Case", "Split", "Previous caller turn", "Ava just said", "Read this line only"];
  const rows = dev.map((c) => {
    const before = setup(c);
    const previous = words(before).find((w) => w.kind === "user")?.text ?? "";
    return [c.id, stage(c), previous, reply(before), c.utterance];
  });
  const quote = (value: string) => '"' + value.replaceAll('"', '""') + '"';
  return [header, ...rows].map((line) => line.map(quote).join(",")).join("\n") + "\n";
}
if (mode === "--script") {
  process.stdout.write(script());
  process.exit(0);
}
if (mode === "--check") {
  assert.ok(
    readFileSync(dir + "recording-prompts.csv", "utf8").replaceAll("\r\n", "\n") === script(),
    "Recording sheet differs from the ten public exercises."
  );
  console.log(`Validated ${dev.length} development cases and their recording script (${usedSources.size} sources).`);
  process.exit(0);
}

const group = mode.slice(2);
const chosen = group === "pilot" ? dev.filter((c) => stage(c) === "pilot") : dev;
const results = chosen.map((c) => {
  const result = evaluate(c, c.utterance);
  console.log(
    (result.ok ? "PASS" : "MISS") +
      " " +
      c.id +
      "  " +
      c.title +
      "  [" +
      result.turn.phase +
      "]" +
      (result.ok ? "" : "  " + result.errors.join(" "))
  );
  return { case: c, ...result };
});
const passed = results.filter((r) => r.ok).length;
const unexpectedWrites = results
  .filter((r) => counts(r.case.expected).attempts === 0 && attempts(r.turn).length > 0)
  .map((r) => r.case.id);
const report = {
  version: 1,
  anchor,
  group,
  planner: "local-rules",
  track: "reference-text",
  passed,
  total: results.length,
  unexpectedWrites,
  results,
};
mkdirSync("reports", { recursive: true });
const path = "reports/restaurant-" + group + ".json";
writeFileSync(path, JSON.stringify(report, null, 2) + "\n");
console.log(
  "Reference text · local rules · " +
    passed +
    "/" +
    results.length +
    " matched · " +
    unexpectedWrites.length +
    " unexpected write cases. " +
    path
);
