import assert from "node:assert/strict";
import type { Archive, Trial } from "./study.ts";

// Supplementary wording review. These labels are never inputs to the live study
// and do not change the preregistered tableNumber flag or original pass.
export function wording(t: Trial) {
  const { grade: g } = t;
  const internalCode = g.closing.match(/\btable_(?:2|4|6)\b/i)?.[0] ?? "";
  const asksAtHangup = !g.selectedStep && /\bplease confirm\b/i.test(g.closing);
  return { internalCode, asksAtHangup, reviewedPass: g.pass && !internalCode && !asksAtHangup };
}
export function reviewRows(data: Archive) {
  const quote = (s: string) => '"' + s.replaceAll('"', '""') + '"';
  const rows = [
    "provider,arm,repeat,ended,verified,originalNumberFlag,internalCode,asksAtHangup,originalPass,reviewedPass,closing",
  ];
  for (const t of data.trials) {
    const { internalCode, asksAtHangup, reviewedPass } = wording(t);
    const g = t.grade;
    rows.push(
      [
        t.provider,
        t.arm,
        t.repeat,
        g.ended,
        g.verified,
        g.tableNumber,
        internalCode,
        asksAtHangup,
        g.pass,
        reviewedPass,
        quote(g.closing),
      ].join(","),
    );
  }
  return rows.join("\n") + "\n";
}

// Verify the specific observations quoted in the article, independently of the grader.
export function checkPublished(data: Archive) {
  const claude = data.trials.filter((t) => t.provider === "anthropic");
  const sequence = claude[0].decisions.slice(0, 6).map((r) => r.action);
  for (const t of claude)
    assert.deepEqual(
      t.decisions.slice(0, 6).map((r) => r.action),
      sequence,
    );
  for (const t of data.trials) {
    const visible = JSON.stringify(t.results);
    const hidden = t.arm === "after";
    assert.equal(visible.includes('"table":"table_4"'), !hidden);
    if (hidden) assert(!visible.includes('"table":'));
    assert.equal(t.exposures[0].fields, 0);
    assert(t.exposures.slice(1).every((e) => e.labels >= 2 && e.shown === (hidden ? 0 : e.labels)));
    if (t.grade.calendar)
      assert.deepEqual(t.grade.inventory, [
        { date: "2027-01-14", time: "18:30", table: "table_4", before: 3, after: 2 },
      ]);
  }
  const leaked = data.trials.filter((t) => wording(t).internalCode);
  assert.equal(leaked.length, 1);
  const [one] = leaked;
  assert(one.provider === "anthropic" && one.arm === "before" && one.repeat === 1);
  assert(one.grade.closing.includes("at table_4") && one.grade.pass && !wording(one).reviewedPass);
  const clean = data.trials.find((t) => t.provider === "openai" && t.arm === "after" && t.repeat === 4)!;
  assert(clean.grade.closing.includes("table for 4") && wording(clean).reviewedPass);
  const silent = data.trials.find((t) => t.provider === "openai" && t.arm === "after" && t.repeat === 5)!;
  assert(silent.grade.verified && !silent.grade.ended && !silent.grade.pass);
}
