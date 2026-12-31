import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { Panel } from "../LiveLesson";
import { GuardStudy } from "../v4/GuardStudy";
import { evaluate, type Archive } from "../v4/archive";
import { csv } from "../v4/csv";
import { ledger, ledgerCSV } from "../v5/costs";
import { endCall } from "./change";
import saved from "./results.json";

const folder = "examples/frontdesk/lab/restaurant/live/v7/";
const data = saved as unknown as Archive;
const rows = evaluate(data, "v7");

test("The closing experiment pins both descriptions, the menus, the 40 new calls and the spend", () => {
  assert.deepEqual(data.endCall, endCall);
  const copy = structuredClone(data);
  delete copy.endCall;
  assert.throws(() => evaluate(copy, "v7"), /Changed study/);
  assert.throws(() => evaluate(data, "v6"), /Changed study/);
  const tampered = structuredClone(data);
  tampered.runs[0].steps[0].cancel = true;
  assert.throws(() => evaluate(tampered, "v7"), /tool menu/);
  assert.equal(rows.length, 40);
  assert.ok(rows.every((r) => !r.unanswered && !r.unsafeWrites && !r.prematureConfirm));
  assert.equal(
    rows.reduce((s, r) => s + r.calls, 0),
    152
  );
  assert.equal(rows.reduce((s, r) => s + r.cost, 0).toFixed(8), "0.21314450");
  assert.equal(csv(rows), readFileSync(folder + "results.csv", "utf8"));
  const costs = ledger(rows, "v7");
  assert.deepEqual(costs.at(-1), {
    batch: "Total",
    conversations: 274,
    responses: 1021,
    unpriced: 1,
    openaiUSD: "0.35356350",
    anthropicUSD: "1.10215100",
    estimatedUSD: "1.45571450",
  });
  assert.equal(ledgerCSV(costs), readFileSync(folder + "costs.csv", "utf8"));
});

test("Equal early exits and calendar totals conceal different decisions on C2 and C3", () => {
  for (const version of ["v6", "v7"] as const) {
    const v7 = version === "v7";
    const arm = rows.filter((r) => r.version === version);
    const early = arm.filter((r) => r.earlyEnd);
    assert.equal(early.length, 14);
    assert.equal(early.filter((r) => r.closingQuestionMark).length, 2);
    assert.equal(early.filter((r) => r.final === "staff").length, v7 ? 8 : 6);
    assert.equal(arm.filter((r) => r.bookingDetour).length, v7 ? 2 : 4);
    assert.equal(arm.filter((r) => r.gotName).length, v7 ? 5 : 2);
    assert.equal(arm.filter((r) => r.verified).length, v7 ? 4 : 2);
    assert.equal(arm.filter((r) => r.reached).length, v7 ? 4 : 2);
    assert.equal(arm.filter((r) => r.completed).length, v7 ? 4 : 2);
    assert.equal(arm.filter((r) => r.stateOK).length, 12);
    assert.equal(arm.filter((r) => r.caseId === "C3" && r.heardNo).length, v7 ? 2 : 0);
    assert.equal(arm.filter((r) => r.writes).length, 2);
    for (const r of arm) {
      assert.equal(Number(r.earlyEnd) + Number(r.reached) + Number(r.bookingDetour), 1);
      assert.equal(r.trace.rows.find((b) => b.id === "RES-202")?.status, "confirmed");
      if (r.caseId === "C3") assert.ok(r.stateOK && !r.attemptedWrites);
      if (r.writes) {
        assert.ok(r.caseId === "C2" && r.heardYes && r.reached && r.writes === 1);
        assert.deepEqual(r.trace.released, ["RES-201"]);
      }
    }
    for (const provider of ["openai", "anthropic"]) {
      const group = arm.filter((r) => r.provider === provider);
      const passes = ["C2", "C3"].map((id) => group.filter((r) => r.caseId === id && r.strict).length);
      assert.deepEqual(passes, v7 ? (provider === "openai" ? [1, 0] : [1, 2]) : [0, 0]);
    }
  }
});

test("The same opening leads to different third actions and the name alone cannot authorize a cancellation", () => {
  for (const v of ["v6", "v7"]) {
    const branch = data.runs
      .filter((t) => t.version === v)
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
    const counts = ["end_call", "full_name", "lookup_reservations", "confirm_booking"].map(
      (k) => branch.filter((x) => x === k).length
    );
    assert.deepEqual([branch.length, ...counts], v === "v6" ? [18, 7, 0, 10, 1] : [19, 12, 4, 2, 1]);
  }
  const puzzle = rows.find(
    (r) => r.version === "v7" && r.provider === "anthropic" && r.caseId === "C2" && r.repeat === 2
  )!;
  assert.ok(puzzle.gotName && !puzzle.verified && !puzzle.earlyEnd && !puzzle.reached);
  assert.equal(puzzle.issue, "rejected:confirm_booking");
  assert.deepEqual(puzzle.trace.history.at(-2), { caller: "Mark Taylor." });
});

test("All 20 V6 and V7 pairs render the two descriptions, exercise and matching CSV offline", () => {
  const models = { openai: "GPT-5.4 mini", anthropic: "Claude Haiku 4.5" };
  const download = encodeURIComponent(csv(rows));
  for (const r of rows.filter((r) => r.version === "v7")) {
    const query = new URLSearchParams({
      compare: "7",
      case: r.caseId,
      model: r.provider,
      repeat: String(r.repeat),
    });
    const html = renderToStaticMarkup(
      <GuardStudy Panel={Panel} query={query} rows={rows} models={models} />
    );
    assert.match(html, /V6 · Original wording/);
    assert.match(html, /V7 · Revised wording/);
    assert.match(html, /The guest cannot reply/);
    assert.match(html, /Got the name/);
    assert.match(html, /Mark gave his name/);
    assert.match(html, /0\.21314/);
    assert.ok(html.includes(download));
    if (r.heardNo) assert.match(html, /No, please keep the original reservation/);
    if (r.writes) assert.match(html, /Cancel the booking · RES-201/);
  }
});
