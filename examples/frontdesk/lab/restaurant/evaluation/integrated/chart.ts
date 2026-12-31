import assert from "node:assert/strict";
import { providers } from "../providers.ts";
import { cases, type Case } from "../callers.ts";
import { arms, type Trial } from "./study.ts";
import { stats, sum } from "./metrics.ts";

const names: Record<Case, string> = {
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
export function chart(ts: Trial[]) {
  const marks = [
    '<circle r="7" fill="#186457"/>',
    '<rect x="-6.5" y="-6.5" width="13" height="13" rx="1" fill="#6260c5"/>',
    '<circle r="5.7" stroke="#b25b04" stroke-width="2.6" fill="none"/>',
    '<path d="M-5 -5L5 5M5 -5L-5 5" stroke="#b32246" stroke-width="3.6" stroke-linecap="round"/>',
  ];
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="920" height="690" viewBox="0 0 920 690" role="img" aria-labelledby="title desc">',
    '<title id="title">Restaurant regression · 240 conversations</title>',
    '<desc id="desc">One shape per call, grouped by provider. Both arms have two incorrect databases. Squares identify six recovered replies whose sole error was an intercepted draft.</desc>',
    '<rect width="920" height="690" rx="14" fill="#ffffff"/>',
    '<g font-family="Inter, system-ui, Arial, sans-serif" font-size="17" fill="#142d40">',
  ];
  const text = (x: number, y: number, label: string, attrs = "") =>
    svg.push('<text x="' + x + '" y="' + y + '" ' + attrs + ">" + label + "</text>");
  const mark = (x: number, y: number, i: number) =>
    svg.push('<g transform="translate(' + x + " " + y + ')">' + marks[i] + "</g>");
  text(24, 38, "Restaurant booking   /   240 calls", 'font-size="23" font-weight="700"');
  text(894, 37, "Strict process score", 'text-anchor="end" fill="#4c6170"');
  for (const [x, i, label] of [
    [32, 0, "Pass"],
    [140, 1, "Only a rejected draft"],
    [372, 2, "Other process failure"],
    [633, 3, "Incorrect database"],
  ] as const) {
    mark(x, 75, i);
    text(x + 17, 81, label);
  }
  svg.push('<path d="M24 101H896M24 166H896" stroke="#c1d0d6"/>');
  text(24, 141, "Scenario", 'font-weight="700"');
  text(866, 141, "Δ", 'font-size="20" text-anchor="middle" font-weight="700"');
  for (const [i, arm] of arms.entries()) {
    const x = 267 + i * 290;
    text(
      x - 6,
      129,
      (arm === "before" ? "Before" : "After") +
        "   " +
        sum(
          ts.filter((t) => t.arm === arm),
          "pass",
        ) +
        "/120",
      'font-weight="700" font-size="19"',
    );
    text(x + 41, 154, "OpenAI", 'text-anchor="middle" fill="#4c6170" font-size="15"');
    text(x + 160, 154, "Anthropic", 'text-anchor="middle" fill="#4c6170" font-size="15"');
    text(x + 242, 154, "Pass", 'text-anchor="middle" fill="#4c6170" font-size="15"');
  }
  for (const [i, id] of cases.entries()) {
    const y = 188 + i * 40;
    if (!(i % 2))
      svg.push('<rect x="15" y="' + (y - 19) + '" width="890" height="38" rx="5" fill="#f1f6f6"/>');
    text(24, y + 6, id, 'font-weight="650" fill="#41596b"');
    text(67, y + 6, names[id]);
    const totals = arms.map((arm, j) => {
      const g = ts.filter((t) => t.id === id && t.arm === arm);
      const x = 267 + j * 290;
      for (const [k, p] of providers.entries())
        for (let r = 1; r <= 5; r++) {
          const t = g.find((t) => t.provider === p && t.repeat === r);
          assert(t);
          mark(
            x + k * 119 + (r - 1) * 21,
            y,
            t.grade.pass ? 0 : !t.grade.calendar ? 3 : stats(t).service ? 1 : 2,
          );
        }
      const n = sum(g, "pass");
      text(x + 242, y + 6, String(n), 'text-anchor="middle" font-weight="650"');
      return n;
    });
    const change = totals[1] - totals[0];
    const color = change > 0 ? "#186457" : change < 0 ? "#b32246" : "#768793";
    text(
      866,
      y + 6,
      (change > 0 ? "+" : "") + change,
      'text-anchor="middle" font-weight="650" fill="' + color + '"',
    );
  }
  text(
    24,
    673,
    "One mark per call. Each provider ran five independent repeats per scenario and version.",
    'font-size="15" fill="#4c6170"',
  );
  return svg.concat("</g>", "</svg>", "").join("\n");
}
