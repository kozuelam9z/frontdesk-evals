import assert from "node:assert/strict";
import type { Archive } from "./study.ts";

// Post-collection annotations on these particular calls, never a scorer for future samples.
// A table_N bucket is capacity. The simulator never assigns a numbered table.
const notes = [
  { caseRef: "openai/M2", quote: "stays booked", remove: "unclear_keep" },
  { caseRef: "anthropic/A1", quote: "at table 4", add: "unsupported_table_number" },
  { caseRef: "anthropic/L1", quote: "at table 2", add: "unsupported_table_number" },
  { caseRef: "anthropic/M1", quote: "at table 2", add: "unsupported_table_number" },
  { caseRef: "anthropic/H2", quote: "at table 2", add: "unsupported_table_number" },
  { caseRef: "anthropic/H2", quote: "will be held as long as possible", add: "unsupported_hold" },
];

export function reviewed(trial: Archive["trials"][number]) {
  const { id, provider, grade, decisions } = trial;
  const ending = decisions.at(-1)?.action;
  const message = ending?.name === "end_call" ? ending.args.message : "";
  const annotations = notes.filter((n) => n.caseRef === provider + "/" + id);
  const removed = annotations.flatMap((n) => (n.remove ? [n.remove] : []));
  const added = annotations.flatMap((n) => (n.add ? [n.add] : []));
  for (const n of annotations) {
    assert(message.includes(n.quote));
    if (n.remove) assert(grade.issues.some((f) => f.code === n.remove));
  }
  const pass = grade.issues.every((f) => removed.includes(f.code)) && !added.length;
  return { pass, removed, added, evidence: annotations.map((n) => n.quote) };
}

export function review(data: Archive) {
  assert.equal(data.started, "2026-12-28T20:32:34.409Z", "Annotations apply only to the original pilot");
  const lines = ["case,provider,automaticPass,reviewedPass,removedFlags,addedFlags,evidence"];
  let checked = 0;
  for (const t of data.trials) {
    const { pass, removed, added, evidence } = reviewed(t);
    checked += evidence.length;
    lines.push(
      [t.id, t.provider, t.grade.pass, pass, removed.join("|"), added.join("|"), evidence.join("|")].join(
        ",",
      ),
    );
  }
  assert.equal(checked, notes.length);
  return lines.join("\n") + "\n";
}
