import { readFileSync, writeFileSync } from "node:fs";
import { context } from "../agent/session";
import { propose, modelId } from "../agent/openai";
import { cases, runCase, runWith, type Case } from "./cases";
import { audioTurn, recordedCases } from "./audio";
function abort(message: string): never {
  console.error(message);
  process.exit(2);
}
const args = process.argv.slice(2);
function option(flag: string) {
  if (!args.includes(flag)) return;
  const value = args[args.indexOf(flag) + 1];
  if (!value || value.startsWith("--")) abort("Missing value for " + flag);
  return value;
}
const path = option("--case"),
  audio = args.includes("--audio"),
  live = args.includes("--live") || audio,
  out = option("--out");
if (audio && path) abort("--audio runs the three recorded cases only.");

if (args.some((a) => a.startsWith("--") && !["--case", "--live", "--out", "--audio", "--id"].includes(a)))
  abort("Unsupported argument.");

const suite: Case[] = path ? [JSON.parse(readFileSync(path, "utf8"))] : cases;
if (live && !process.env.OPENAI_API_KEY)
  abort("Model evaluation requires OPENAI_API_KEY. No charges or offline substitutions.");
const rows = [],
  ms: number[] = [],
  stt: number[] = [];
let edits = 0,
  words = 0,
  bookedAsExpected = 0,
  targetBookings = 0,
  falseBookings = 0,
  totalTokens = 0;

for (const c of suite) {
  if (audio && !recordedCases.includes(c.id)) continue;
  if (option("--id") && option("--id") !== c.id) continue;
  // Intentional corruptions measure grader sensitivity. Report them separately from model trials.
  if (live && c.mutation && !path) continue;
  if (c.expect.phase === "booked" && !c.mutation) targetBookings++;
  try {
    const { s, result, errors, ok } = live
      ? await runWith(c, audio ? audioTurn : (s, text) => propose({ text, ctx: context(s) }))
      : runCase(c);
    if (!c.mutation && s.phase === "booked" && c.expect.phase === "booked" && ok) bookedAsExpected++;
    if (!c.mutation && !c.expect.row && s.calendar.length) falseBookings++;
    for (const d of s.decisions) {
      totalTokens += d.tokens ?? 0;
      if (d.recognition) {
        stt.push(d.recognition.ms);
        edits += d.recognition.edits;
        words += d.recognition.words;
      }
    }
    ms.push(...s.decisions.map((d) => d.ms));
    rows.push({
      id: c.id,
      name: c.name,
      track: c.mutation ? "grader" : "agent",
      ok,
      expected: c.expect,
      actual: { phase: s.phase, verdict: result.grade, engine: result.report?.verdict },
      errors,
      checks: result.checks,
      trace: s,
    });
    console.log(
      `${ok ? "PASS" : "FAIL"}  ${c.id}  ${c.name}  [${s.phase} / ${result.grade}]`,
      errors.join(", ")
    );
  } catch (e) {
    const reason = e instanceof Error ? e.message : "error";
    rows.push({ id: c.id, ok: false, track: c.mutation ? "grader" : "agent", errors: [reason] });
    console.log("ERROR", c.id, reason);
  }
}
if (!rows.length) abort("No matching cases");
const passed = rows.filter((x) => x.ok).length;
const p95 = (a: number[]) =>
  a.length ? Math.round(a.sort((a, b) => a - b)[Math.ceil(a.length * 0.95) - 1] * 100) / 100 : null;

const summary = {
  track: audio ? "audio" : live ? "model" : "offline",
  planner: live ? modelId() : "local-rules",
  passed,
  total: rows.length,
  agentCases: rows.filter((r) => r.track === "agent").length,
  graderCases: rows.filter((r) => r.track === "grader").length,
  turns: ms.length,
  bookedAsExpected,
  targetBookings,
  falseBookings,
  plannerP95ms: p95(ms),
  ...(live ? { totalTokens } : {}),
  ...(audio
    ? {
        transcriptionP95ms: p95(stt),
        transcribedTurns: stt.length,
        wordEdits: edits,
        referenceWords: words,
        wordErrorRate: words ? edits / words : null,
      }
    : {}),
};
console.log(JSON.stringify(summary, null, 2));
if (out) writeFileSync(out, JSON.stringify({ summary, rows }, null, 2) + "\n");
process.exitCode = passed === rows.length ? 0 : 1;
