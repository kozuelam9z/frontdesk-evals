import assert from "node:assert/strict";
import { providers } from "../../providers.ts";
import { cases, type Case } from "../scenarios.ts";
import { arms } from "../a1/confirmation.ts";
import type { Trial } from "./study.ts";

const labels: Record<Case, string> = {
  Q1: "Dinner hours",
  A1: "Choose a time",
  B3: "New booking",
  B4: "Guest correction",
  L1: "Find a booking",
  M2: "Keep original",
  M1: "Change booking",
  C2: "Cancel",
  C3: "Decline to cancel",
  H1: "Private room",
  H2: "Late arrival",
  E1: "Read timeout",
};

// One mark per saved conversation. Shape carries the same information as color.
export function chart(ts: Trial[]) {
  const totals = arms.map((arm) => ts.filter((t) => t.arm === arm && t.grade.pass).length);
  const mark = (x: number, y: number, kind: "pass" | "process" | "db") => {
    if (kind === "pass") return `<circle cx="${x}" cy="${y}" r="7" fill="#5842c5"/>`;
    if (kind === "process")
      return `<circle cx="${x}" cy="${y}" r="5.6" fill="#fff" stroke="#aa5b03" stroke-width="2.8"/>`;
    return `<path d="M${x - 5} ${y - 5}l10 10m0 -10l-10 10" stroke="#ba2541" stroke-linecap="round" stroke-width="3.4"/>`;
  };
  const lines = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="740" height="604" viewBox="0 0 740 604" role="img" aria-labelledby="title desc">',
    `<title id="title">Full passes out of 120 conversations. Original ${totals[0]}, final ${totals[1]}.</title>`,
    '<desc id="desc">Each row has five GPT runs followed by five Claude runs per version. Solid dots pass all checks. Rings flag a process failure with the correct database. Crosses flag an incorrect database. Each row ends with its pass count.</desc>',
    '<rect x=".5" y=".5" width="739" height="603" rx="12" fill="#ffffff" stroke="#dfe3ee"/>',
    '<g font-family="Inter, system-ui, -apple-system, Segoe UI, sans-serif" fill="#212339" font-size="17">',
    mark(28, 32, "pass"),
    '<text x="45" y="38">Full pass</text>',
    mark(171, 32, "process"),
    '<text x="187" y="38">Correct record, failed process</text>',
    mark(487, 32, "db"),
    '<text x="503" y="38">Wrong database state</text>',
    '<path d="M20 63H720M20 136H720" stroke="#e0e4ec"/>',
    '<text x="20" y="99" font-size="20" font-weight="650">Scenario</text>',
    '<text x="20" y="123" fill="#566080" font-size="15">One mark per call</text>',
  ];
  for (const [i, arm] of arms.entries()) {
    const x = 248 + i * 248;
    lines.push(
      `<text x="${x - 7}" y="99" font-size="20" font-weight="650">${arm === "after" ? "Final" : "Original"} · ${totals[i]}/120</text>`,
      `<text x="${x + 38}" y="123" text-anchor="middle" font-size="15" fill="#566080">GPT</text>`,
      `<text x="${x + 143}" y="123" text-anchor="middle" font-size="15" fill="#566080">Claude</text>`,
    );
  }
  for (const [idx, id] of cases.entries()) {
    const y = 158 + idx * 38;
    if (idx % 2 === 0)
      lines.push(`<rect x="10" y="${y - 19}" width="720" height="38" rx="4" fill="#f6f7fa"/>`);
    lines.push(
      `<text x="20" y="${y + 6}" fill="#566080" font-weight="600">${id}</text><text x="62" y="${y + 6}">${labels[id]}</text>`,
    );
    for (const [i, arm] of arms.entries()) {
      const x = 248 + i * 248;
      const runs = ts.filter((t) => t.id === id && t.arm === arm);
      for (const [j, p] of providers.entries()) {
        for (let k = 0; k < 5; k++) {
          const t = runs.find((t) => t.provider === p && t.repeat === k + 1);
          assert(t);
          lines.push(
            mark(x + j * 105 + k * 19, y, t.grade.pass ? "pass" : t.grade.calendar ? "process" : "db"),
          );
        }
      }
      lines.push(
        `<text x="${x + 218}" y="${y + 6}" text-anchor="end" font-weight="650">${runs.filter((t) => t.grade.pass).length}</text>`,
      );
    }
  }
  return lines.concat("</g>", "</svg>", "").join("\n");
}
