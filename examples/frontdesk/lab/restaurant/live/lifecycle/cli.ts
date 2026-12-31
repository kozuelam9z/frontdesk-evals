import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { providers } from "../providers.ts";
import { parseAction } from "./contract.ts";
import { checks } from "./checks.ts";
import { review, reviewed } from "./review.ts";
import { archive, money, protocol, publicItem, root, totals, type Archive, type Journal } from "./study.ts";

const path = resolve("reports/restaurant-lifecycle-pilot.json");
function load(): Journal {
  const state: Journal = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(state.protocol, protocol, "The frozen pilot changed");
  assert.equal(Object.keys(state.pending).length, 0, "Unresolved request. Reconcile usage before resuming.");
  assert(state.records.every((r) => r.responseId && r.calls));
  assert.equal(new Set(state.records.map((r) => r.responseId)).size, state.records.length);
  for (const r of state.records) {
    if (!r.action) continue;
    assert.equal(r.calls.length, 1);
    const raw = r.calls[0] as { type: string; name: string; arguments: string; input: unknown };
    const open = r.provider === "openai";
    assert.equal(raw.type, open ? "function_call" : "tool_use");
    assert.deepEqual(r.action, parseAction(raw.name, open ? JSON.parse(raw.arguments) : raw.input));
  }
  return state;
}
function showTrace(data: Archive, id: string) {
  const chosen = data.trials.filter((t) => t.id === id.toUpperCase());
  assert.equal(chosen.length, providers.length, "Choose a case from results.csv");
  for (const t of chosen) {
    console.log(
      "\n" + t.provider + " · " + t.id + " · start " + t.source + " · $" + money(t.decisions).toFixed(6),
    );
    console.log("Guest >", t.caller);
    for (const [i, r] of t.decisions.entries()) {
      console.log(r.step, r.action?.name ?? r.invalid, JSON.stringify(r.action?.args));
      if (t.results[i]) console.log("  ↳", JSON.stringify(t.results[i]));
    }
    console.log("Inventory", JSON.stringify(t.grade.inventory));
    console.log(
      "Database match",
      t.grade.calendar,
      "· automatic pass",
      t.grade.pass,
      "· issues",
      JSON.stringify(t.grade.issues),
    );
    console.log("Closing review", JSON.stringify(reviewed(t)));
  }
}
function compare(useLocal: boolean, trace?: string) {
  let data: Archive;
  if (useLocal) {
    const state = load();
    data = archive(state.started, state.records.map(publicItem));
    if (state.failures.length) console.log("HTTP errors without usage", state.failures.length);
  } else {
    const saved: Archive = JSON.parse(readFileSync(new URL("results.json", root), "utf8"));
    data = archive(
      saved.started,
      saved.trials.flatMap((t) => t.decisions),
    );
  }
  const files = { ...totals(data), "review.csv": review(data) };
  for (const [name, content] of Object.entries(files)) {
    const url = new URL(name, root);
    assert.equal(readFileSync(url, "utf8") === content, true, "Mismatch in " + name);
  }
  if (trace) showTrace(data, trace);
  else {
    console.log(files["results.csv"] + files["costs.csv"]);
    for (const p of providers) {
      const calls = data.trials.filter((t) => t.provider === p);
      console.log(
        p,
        "·",
        calls.length,
        "calls ·",
        calls.filter((t) => t.grade.calendar).length,
        "database matches ·",
        calls.filter((t) => t.grade.pass).length,
        "automatic passes ·",
        calls.filter((t) => reviewed(t).pass).length,
        "after review",
      );
    }
  }
}
try {
  checks();
  const arg = process.argv.slice(2).join(" ");
  console.log("Protocol", protocol, "· offline only");
  if (arg === "--audit") compare(true);
  else if (arg.startsWith("--trace ")) compare(false, arg.slice(8));
  else if (arg === "--compare" || !arg) compare(false);
  else throw Error("Use --compare, --audit or --trace CASE");
} catch (error) {
  console.error(error instanceof Error ? error.message.slice(0, 280) : "Lifecycle check failed");
  process.exitCode = 1;
}
