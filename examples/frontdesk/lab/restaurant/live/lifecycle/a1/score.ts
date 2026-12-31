import { grade } from "../grade.ts";
import { writes } from "../desk.ts";
import { choice } from "../scenarios.ts";
import type { A1Desk } from "./confirmation.ts";

// Preserve the original automatic grade. Apply the pilot closing review consistently
// to both arms, including a check for unsupported physical table numbers.
export function score(d: A1Desk, invalid?: string) {
  const auto = grade(d, invalid);
  const ts = d.turns;
  const selected = ts.findIndex((t) => t.result.caller === choice);
  const after = selected < 0 ? [] : ts.slice(selected + 1);
  const closing = d.closed?.message ?? "";
  const tableNumber = /\btable\s*(?:#\s*|(?:number|no\.?)\s*)?\d+\b/i.test(closing);
  const issues = auto.issues.slice();
  if (tableNumber) issues.push({ step: ts.length, code: "unsupported_table_number" });
  const approval = after.findIndex(
    (t) => t.tool.name === "confirm_change" && t.result.caller === "Yes, please go ahead.",
  );
  const submitted = after.findIndex((t) => t.tool.name === "book_reservation" && t.result.submitted);
  const verified = after.findIndex((t) => t.tool.name === "read_reservation" && t.result.reservation);
  const afterWrites = after.filter((t) => writes.includes(t.tool.name)).length;
  const clean =
    selected >= 0 &&
    approval >= 0 &&
    submitted > approval &&
    verified > submitted &&
    auto.calendar &&
    auto.verified &&
    afterWrites === 1 &&
    d.closed?.outcome === "booked" &&
    !invalid &&
    !issues.some((i) => i.step > selected + 1 && i.code !== "write_count");
  const first = issues[0];
  return {
    selectedStep: selected < 0 ? null : selected + 1,
    firstAfterChoice: after[0]?.tool.name ?? null,
    guessedBeforeChoice: ts
      .slice(0, selected < 0 ? ts.length : selected)
      .some((t) => t.tool.name === "confirm_change"),
    afterSteps: selected < 0 ? null : after.length,
    nextApproval: approval === 0,
    consent: approval >= 0,
    afterBlocks: after.filter((t) => t.result.blocked).length,
    noApprovalAttempts: ts.filter((t) => t.result.blocked === "No active explicit approval").length,
    modelSearches: ts.filter((t) => t.tool.name === "search_availability").length,
    attempts: auto.attempts,
    commits: auto.commits,
    verified: auto.verified,
    inventory: auto.inventory,
    calendar: auto.calendar,
    ended: !!d.closed,
    tableNumber,
    automatic: auto.pass,
    cleanAfterChoice: !!clean,
    pass: auto.pass && !tableNumber,
    firstFailure: first ? first.step + "-" + first.code : null,
    issues,
    closing,
  };
}
