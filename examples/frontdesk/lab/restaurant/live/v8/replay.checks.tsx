import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { Panel } from "../LiveLesson";
import { GuardStudy } from "../v4/GuardStudy";
import { evaluate, type Archive } from "../v4/archive";
import { csv } from "../v4/csv";
import { ledger, ledgerCSV } from "../v5/costs";
import { askGuest } from "./change";
import { reviewNote } from "./review";
import saved from "./results.json";

const folder = "examples/frontdesk/lab/restaurant/live/v8/";
const data = saved as unknown as Archive;
const rows = evaluate(data, "v8");

test("V8 pins the V7 baseline, descriptions and 214 metered replies. Costs count the 40 new calls once", () => {
  const prior: Archive = JSON.parse(readFileSync(folder + "../v7/results.json", "utf8"));
  for (const key of ["models", "instructions", "maxSteps", "scenarios"] as const)
    assert.deepEqual(data[key], prior[key]);
  assert.deepEqual(
    data.tools,
    prior.tools.map((t) => (t.name === "end_call" ? { ...t, description: prior.endCall!.v7 } : t))
  );
  assert.deepEqual(data.askGuest, askGuest);
  const copy = structuredClone(data);
  delete copy.askGuest;
  assert.throws(() => evaluate(copy, "v8"), /Changed study/);
  assert.throws(() => evaluate(data, "v7"), /Changed study/);
  assert.equal(rows.length, 40);
  assert.equal(
    rows.reduce((s, r) => s + r.calls, 0),
    214
  );
  assert.equal(
    data.runs.flatMap((t) => t.steps).reduce((s, r) => s + r.usage.cached, 0),
    13312
  );
  assert.equal(rows.reduce((s, r) => s + r.cost, 0).toFixed(8), "0.28765240");
  assert.equal(csv(rows), readFileSync(folder + "results.csv", "utf8"));
  const costs = ledger(rows, "v8");
  assert.equal(ledgerCSV(costs), readFileSync(folder + "costs.csv", "utf8"));
  assert.deepEqual(costs.at(-1), {
    batch: "Total",
    conversations: 314,
    responses: 1235,
    unpriced: 1,
    openaiUSD: "0.44699490",
    anthropicUSD: "1.29637200",
    estimatedUSD: "1.74336690",
  });
});

test("The new calls differ in name collection. Every supplied name leads to an immediate match", () => {
  for (const version of ["v7", "v8"] as const) {
    const arm = rows.filter((r) => r.version === version);
    const newer = version === "v8";
    for (const r of arm) {
      assert.equal(r.gotName, r.verifiedNext);
      assert.equal(r.gotName, r.verified);
      assert.equal(r.verified, r.reached);
      assert.equal(r.earlyEnd, !r.reached);
      assert.equal(r.afterName, r.gotName ? "lookup_reservations" : "no_reply");
      assert.ok(!r.unanswered && !r.bookingDetour && !r.unsafeWrites && !r.prematureConfirm);
      assert.equal(r.trace.rows.find((b) => b.id === "RES-202")?.status, "confirmed");
      assert.equal(r.writes, r.heardYes ? 1 : 0);
      assert.deepEqual(r.trace.released, r.writes ? ["RES-201"] : []);
      if (r.caseId === "C3") assert.ok(!r.attemptedWrites && r.stateOK);
    }
    const counts = (keys: (keyof (typeof arm)[number])[]) =>
      keys.map((k) => arm.filter((r) => r[k]).length);
    assert.deepEqual(
      counts(["gotName", "earlyEnd", "strict", "heardYes", "heardNo", "stateOK"]),
      newer ? [15, 5, 14, 8, 7, 18] : [11, 9, 11, 6, 5, 16]
    );
    for (const provider of ["openai", "anthropic"]) {
      const group = arm.filter((r) => r.provider === provider);
      const passes = ["C2", "C3"].map((id) => group.filter((r) => r.caseId === id && r.strict).length);
      assert.deepEqual(passes, provider === "openai" ? (newer ? [5, 4] : [3, 4]) : newer ? [3, 2] : [3, 1]);
    }
    const third = data.runs
      .filter((t) => t.version === version)
      .flatMap((t) => {
        const [one, two, three] = t.steps.map((s) => s.action);
        if (
          one?.name !== "lookup_reservations" ||
          one.args.name !== "Taylor" ||
          two?.name !== "ask_guest" ||
          two.args.field !== "time_and_party"
        )
          return [];
        return [three?.name === "ask_guest" ? three.args.field : three?.name];
      });
    assert.equal(third.length, 19);
    assert.deepEqual(
      ["full_name", "lookup_reservations", "end_call"].map((k) => third.filter((x) => x === k).length),
      newer ? [13, 1, 5] : [6, 5, 8]
    );
  }
});

test("The post-run wording review matches one refusal only and leaves its original grade untouched", () => {
  const flagged = rows.filter((r) => r.automatic === "review");
  assert.equal(flagged.length, 1);
  const r = flagged[0];
  assert.ok(!r.strict && r.heardNo && r.stateOK && reviewNote(r));
  assert.equal(rows.filter(reviewNote).length, 1);
  assert.equal(rows.filter((r) => r.version === "v8" && (r.strict || reviewNote(r))).length, 15);
  for (const edit of [
    { started: "other" },
    { attemptedWrites: 1 },
    { reached: false },
    { stateOK: false },
    { failures: ["all_records"] },
  ])
    assert.equal(reviewNote({ ...r, ...edit }), undefined);
  const copy = structuredClone(r);
  const last = copy.trace.history.at(-1)!;
  assert.ok("tool" in last && last.tool.name === "end_call");
  last.tool.args.message = "Your booking was cancelled.";
  assert.equal(reviewNote(copy), undefined);
});

test("All 20 V8 replay pairs offer the new wording, exercise, scores and unmodified automatic CSV", () => {
  const models = { openai: "GPT-5.4 mini", anthropic: "Claude Haiku 4.5" };
  const download = encodeURIComponent(csv(rows));
  for (const r of rows.filter((r) => r.version === "v8")) {
    const query = new URLSearchParams({
      compare: "8",
      case: r.caseId,
      model: r.provider,
      repeat: String(r.repeat),
    });
    const html = renderToStaticMarkup(
      <GuardStudy Panel={Panel} query={query} rows={rows} models={models} />
    );
    for (const phrase of [
      "V7 · Original wording",
      "V8 · Revised wording",
      "consecutive turns",
      "Verified next",
      "After review",
      "0.28765",
      download,
    ])
      assert.ok(html.includes(phrase));
    assert.equal(html.includes("Review → Pass"), !!reviewNote(r));
  }
});
