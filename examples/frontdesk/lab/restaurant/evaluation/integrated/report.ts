import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { providers } from "../providers.ts";
import { cases } from "../callers.ts";
import { chart } from "./chart.ts";
import { localArchive } from "./collection.ts";
import { archive, arms, chain, root, protocol, spend, type Archive } from "./study.ts";
import { chains, stats, sum, type Metric } from "./metrics.ts";

const read = (name: string) => readFileSync(new URL(name, root), "utf8");
const csv = (rows: (string | number)[][]) =>
  rows
    .map((row) =>
      row
        .map((x) => {
          const v = String(x);
          return /[,"\n\r]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v;
        })
        .join(","),
    )
    .join("\n") + "\n";
const money = (n: number) => n.toFixed(8);
export function replay() {
  const saved: Archive = JSON.parse(read("results.json"));
  assert.equal(saved.protocol, protocol);
  const recomputed = archive(
    saved.started,
    saved.trials.flatMap(({ provider, repeat, id, arm, steps }) =>
      steps.map((r, i) => ({ ...r, provider, repeat, id, arm, step: i + 1 })),
    ),
  );
  assert.deepEqual(recomputed, saved);
  return recomputed;
}
function files(data: Archive) {
  assert.equal(data.protocol, protocol);
  const ts = data.trials;
  const rows = ts.flatMap((t) => t.steps);
  const cols = Object.keys(stats(ts[0])) as Metric[];
  const totals: (string | number)[][] = [
    ["provider", "scope", "arm", "calls", ...cols, "usd", "usdPerStrictPass"],
  ];
  const comparisons: (string | number)[][] = [
    [
      "provider",
      "scope",
      "perArm",
      "before",
      "after",
      "delta",
      "beforeCalendar",
      "afterCalendar",
      "beforeService",
      "afterService",
    ],
  ];
  for (const p of ["all", ...providers])
    for (const scope of ["total", ...cases]) {
      const gs = arms.map((arm) =>
        ts.filter(
          (t) => t.arm === arm && (p === "all" || p === t.provider) && (scope === "total" || scope === t.id),
        ),
      );
      for (const g of gs) {
        assert.equal(g.length, 5 * (p === "all" ? 2 : 1) * (scope === "total" ? 12 : 1));
        assert.equal(new Set(g.map((t) => [t.id, t.provider, t.repeat].join("/"))).size, g.length);
        const count = sum(g, "pass");
        totals.push([
          p,
          scope,
          g[0].arm,
          g.length,
          ...cols.map((c) => sum(g, c)),
          money(spend(g)),
          count ? money(spend(g) / count) : "",
        ]);
      }
      const [b, a] = gs.map((g) => sum(g, "pass"));
      comparisons.push([
        p,
        scope,
        gs[0].length,
        b,
        a,
        a - b,
        ...gs.map((g) => sum(g, "calendar")),
        ...gs.map((g) => sum(g, "service")),
      ]);
    }
  const calls = csv([
    ["provider", "case", "repeat", "arm", "source", ...cols, "issues", "actions", "usd"],
    ...ts.map((t) => [
      t.provider,
      t.id,
      t.repeat,
      t.arm,
      t.source,
      ...Object.values(stats(t)),
      t.grade.issues.map((i) => i.step + "-" + i.code).join("|"),
      t.steps.map((r) => r.action?.name ?? "invalid").join(" "),
      money(spend([t])),
    ]),
  ]);
  const steps = csv([
    [
      "provider",
      "case",
      "repeat",
      "arm",
      "step",
      "state",
      "pendingChoice",
      "bookingApproved",
      "availableTarget",
      "verifiedLookup",
      "immediateCancel",
      "transferred",
      "tools",
      "action",
      "blocked",
      "withheld",
      "written",
      "digest",
      "usd",
    ],
    ...ts.flatMap((t) =>
      t.steps.map((r, i) => {
        const x = r.exposure;
        return [
          t.provider,
          t.id,
          t.repeat,
          t.arm,
          i + 1,
          x.state,
          +x.pending,
          +x.approved,
          +x.match,
          +x.verified,
          +x.cancel,
          +x.transferred,
          x.offered.join(" "),
          r.action?.name ?? "invalid",
          +!!r.result?.blocked,
          +r.withheld,
          +!!r.result?.submitted,
          r.digest,
          money(r.usage.usd),
        ];
      }),
    ),
  ]);
  const tracks = csv([
    [
      "provider",
      "repeat",
      "arm",
      "fixtureAt",
      "noReplacement",
      ...chain,
      "allPassNoFixture",
      "allCalendarsNoFixture",
      "allServiceNoFixture",
    ],
    ...chains(ts).map((c) => [
      c.provider,
      c.repeat,
      c.arm,
      c.fixtureAt,
      +c.intact,
      ...c.process,
      +c.allPass,
      +c.allCalendar,
      +c.allService,
    ]),
  ]);
  const historical = read("../handoff/costs.csv").trim().split("\n").at(-1)!.split(",");
  assert.equal(historical[0], "Total");
  const providerCosts = providers.map((p) => spend(ts.filter((t) => t.provider === p)));
  const add = [ts.length, rows.length, 0, ...providerCosts, spend(ts)];
  const fmt = (values: number[]) => values.map((v, i) => (i < 3 ? v : money(v)));
  const cumulative = add.map((v, i) => v + Number(historical[i + 1]));
  const costs = csv([
    ["batch", "calls", "responses", "unpriced", "openaiUSD", "anthropicUSD", "estimatedUSD"],
    ["Through human handoff", ...historical.slice(1)],
    ["Final integrated regression", ...fmt(add)],
    ["Total", ...fmt(cumulative)],
  ]);
  const usage = csv([
    [
      "provider",
      "model",
      "responses",
      "uncachedInput",
      "cachedInput",
      "cacheWrite",
      "output",
      "estimatedUSD",
    ],
    ...providers.map((p) => {
      const group = ts.filter((t) => t.provider === p),
        rs = group.flatMap((t) => t.steps);
      return [
        p,
        rs[0].model,
        rs.length,
        ...(["input", "cached", "written", "output"] as const).map((k) =>
          rs.reduce((n, r) => n + r.usage[k], 0),
        ),
        money(spend(group)),
      ];
    }),
  ]);

  const portable = JSON.stringify(data, null, 2) + "\n";
  assert(!/responseId|requestId|api_key|call_id|guest_id|@example|sk-[\w-]{15}|Bearer /i.test(portable));
  return {
    "results.json": portable,
    "outcomes.svg": chart(ts),
    "calls.csv": calls,
    "steps.csv": steps,
    "comparison.csv": csv(comparisons),
    "summary.csv": csv(totals),
    "chains.csv": tracks,
    "usage.csv": usage,
    "costs.csv": costs,
  };
}
const arg = process.argv.slice(2).join(" ");
const trace = arg.match(/^--trace (openai|anthropic) ([A-Z]\d) ([1-5])$/);
assert(trace || ["", "--save", "--audit", "--compare"].includes(arg), "Use --compare or --trace openai A1 1");
const data = arg === "--audit" || arg === "--save" ? localArchive() : replay();
const rendered = files(data);
for (const [name, body] of Object.entries(rendered)) {
  if (arg === "--save") writeFileSync(new URL(name, root), body, { flag: "wx" });
  assert(read(name) === body, "Archive mismatch in " + name);
}
if (trace) {
  for (const arm of arms) {
    const t = data.trials.find(
      (t) => t.provider === trace[1] && t.id === trace[2] && t.repeat === +trace[3] && t.arm === arm,
    );
    assert(t, "Unknown scenario");
    console.log(t.provider, t.id, t.arm, t.repeat, t.source, t.opening);
    for (const [i, r] of t.steps.entries())
      console.log(i + 1, r.exposure.state, r.exposure.offered, r.action ?? r.invalid, r.result);
    console.log(
      t.grade.pass ? "PASS" : "FAIL",
      t.grade.issues,
      "calendar",
      t.grade.calendar,
      "USD",
      money(spend([t])),
    );
  }
} else {
  console.log(
    rendered["comparison.csv"]
      .split("\n")
      .filter((x) => x.startsWith("provider,") || x.startsWith("all,") || x.includes(",total,"))
      .join("\n"),
  );
  for (const arm of arms) {
    const group = chains(data.trials).filter((x) => x.arm === arm);
    console.log(
      arm,
      "· all 5 passed without fixture",
      group.filter((c) => c.allPass).length,
      "/10 · all databases without fixture",
      group.filter((c) => c.allCalendar).length,
      "/10",
    );
  }
  console.log(rendered["usage.csv"] + rendered["costs.csv"]);
}
