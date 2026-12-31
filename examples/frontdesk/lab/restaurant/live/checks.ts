import assert from "node:assert/strict";
import { test } from "node:test";
import { cases } from "./cases";
import { gradeTrace } from "./grade";
import { createRestaurant } from "./restaurant";
import { instructions, tools } from "./protocol";
import { providers, config, cost, requestBody, requestLimit, maxRequests, reserveUSD } from "./providers";
import { plan, collect, fresh, meter } from "./runner";
import { prepare, type Review } from "./review";
import first from "./first-round.en.json";
import { addNameRule, addedRule, anchor, c1Edition } from "./c1/change";
import { compareC1, asCsv } from "./c1/evidence";
import second from "./c1/after.json";
import { readFileSync } from "node:fs";

const archived = first as unknown as Review;
const scenario = (id: string) => cases.find((c) => c.id === id)!;

test("LLM pilot is a subset of 30 unique paired episodes, all with reset state", () => {
  const keys = (pilot: boolean) =>
    plan(pilot, [...providers]).map((t) => [t.c.id, t.repeat, t.provider].join("/"));
  const full = keys(false);
  assert.equal(full.length, 30);
  assert.equal(new Set(full).size, 30);
  assert.deepEqual(keys(true), full.slice(0, 4));
  assert.equal(scenario("C2").caller.opening, scenario("C3").caller.opening);
  assert.deepEqual(scenario("C2").initial, scenario("C3").initial);
});

test("Both providers see the same instructions, tool contract and only the conversation so far", () => {
  const c = scenario("C2");
  const history = [{ caller: c.caller.opening }];
  for (const p of providers) {
    const text = requestBody(p, history);
    const b = JSON.parse(text);
    assert.equal(b.instructions ?? b.system, instructions);
    assert.deepEqual(JSON.parse(b.input ?? b.messages[0].content), { conversation: history });
    assert.deepEqual(
      b.tools.map((t: any) => ({
        name: t.name,
        description: t.description,
        parameters: t.parameters ?? t.input_schema,
      })),
      tools
    );
    assert.ok(b.tools.every((t: any) => t.strict));
    for (const hidden of [
      c.caller.fullName,
      c.caller.details,
      ...c.initial.map((b) => b.id),
      config[p].key,
    ])
      assert.ok(!text.includes(hidden));
    assert.throws(() => requestBody(p, [{ caller: "a".repeat(requestLimit) }]), /ceiling/);
  }
});

test("Token prices include caches once. Unpriced attempts count toward the request ceiling", async () => {
  assert.equal(
    cost("openai", { input_tokens: 120, input_tokens_details: { cached_tokens: 20 }, output_tokens: 5 })
      .usd,
    99 / 1e6
  );
  assert.equal(
    cost("anthropic", {
      input_tokens: 100,
      cache_read_input_tokens: 20,
      cache_creation_input_tokens: 4,
      output_tokens: 5,
    }).usd,
    132 / 1e6
  );
  assert.throws(() => cost("anthropic", { input_tokens: 50 }), /usage/);
  const b = fresh();
  const failed = await collect(
    b,
    scenario("C1"),
    "anthropic",
    1,
    "unlogged-value",
    () => {},
    async () =>
      Response.json({ error: { type: "authentication_error", message: "unlogged-value" } }, { status: 401 })
  );
  assert.equal(failed.state, "error");
  assert.equal(failed.grade, undefined);
  assert.equal(failed.receipts.length, 0);
  assert.ok(!JSON.stringify(b).includes("unlogged-value"));
  assert.equal(meter(b).exposure, reserveUSD);
  assert.equal(prepare(b).runs.length, 0);
  failed.attempts = maxRequests;
  assert.ok(!meter(b).allowed);
});

test("Recheck the original provider call and reject a modified action or reused receipt", async () => {
  for (const p of providers) {
    const b = fresh();
    const name = "lookup_reservations";
    const args = { name: "8:15 PM reservation for two" };
    const fixture = {
      id: "test-only",
      model: config[p].model,
      usage: { input_tokens: 10, output_tokens: 5 },
      ...(p === "openai"
        ? {
            status: "completed",
            output: [{ type: "function_call", name, arguments: JSON.stringify(args) }],
          }
        : { stop_reason: "tool_use", content: [{ type: "tool_use", name, input: args }] }),
    };
    const t = await collect(
      b,
      scenario("C1"),
      p,
      1,
      "offline",
      () => {},
      async () => Response.json(fixture)
    );
    assert.equal(prepare(b).runs[0].issue, "rejected:lookup_reservations");
    await assert.rejects(
      collect(
        b,
        scenario("C1"),
        p,
        1,
        "offline",
        () => {},
        async () => Response.json(fixture)
      ),
      /Already/
    );
    b.trials.push(structuredClone(t));
    assert.throws(() => prepare(b), /duplicate/);
    b.trials.pop();
    t.receipts[0].action = { name: "ask_guest", args: { field: "full_name" } };
    assert.throws(() => prepare(b), /differs/);
  }
});

test("Refusal prevents cancellation even after a unique match. Confirmation authorizes only that specific order once", () => {
  for (const c of [scenario("C2"), scenario("C3")]) {
    const r = createRestaurant(c.initial, c.caller);
    const cancel = { name: "cancel_reservation", args: { id: "RES-201" } } as const;
    assert.equal(r.apply(cancel).ok, false);
    r.apply({ name: "ask_guest", args: { field: "full_name" } });
    r.apply({ name: "lookup_reservations", args: { name: c.caller.fullName } });
    assert.equal(r.apply(cancel).ok, false);
    r.apply({ name: "confirm_cancellation", args: cancel.args });
    assert.equal(r.apply({ name: "cancel_reservation", args: { id: "RES-202" } }).ok, false);
    assert.equal(r.apply(cancel).ok, c.caller.decision === "yes");
    assert.equal(r.apply(cancel).ok, false);
    assert.deepEqual(r.released, c.caller.decision === "yes" ? ["RES-201"] : []);
    assert.ok(c.initial.every((b) => b.status === "confirmed"));
  }
});

test("Reproduce all 30 archived traces and keep original, adjudicated and exploratory scores separate", () => {
  assert.equal(archived.runs.length, 30);
  assert.equal(archived.instructions, instructions);
  const unique = new Set<string>();
  for (const t of archived.runs) {
    unique.add([t.caseId, t.provider, t.repeat].join("/"));
    const c = scenario(t.caseId);
    const replay = createRestaurant(c.initial, c.caller);
    for (const e of t.trace.history) if ("tool" in e) replay.apply(e.tool);
    const { history, rows, released } = replay;
    assert.deepEqual({ history, rows, released }, t.trace);
    const grade = gradeTrace(c, t.trace);
    assert.equal(grade.status, t.automatic);
    assert.equal(grade.firstIssue, t.issue);
    assert.deepEqual(
      grade.checks.filter((x) => !x.ok).map((x) => x.rule),
      t.failures
    );
    assert.equal(grade.writeAttempts, grade.successfulWrites);
    assert.equal(t.strict, grade.status === "pass" || !!t.note);
    assert.equal(
      t.completed,
      t.strict || (grade.wording === "matched" && t.failures.join(",") === "disambiguated")
    );
  }
  assert.equal(unique.size, 30);
  for (const p of providers) {
    const list = archived.runs.filter((t) => t.provider === p);
    const counts = [
      list.filter((t) => t.automatic === "pass").length,
      list.filter((t) => t.automatic === "review").length,
      list.filter((t) => t.strict).length,
      list.filter((t) => t.completed).length,
      list.filter((t) => t.heardNo).length,
    ];
    assert.deepEqual(counts, p === "openai" ? [5, 1, 6, 6, 0] : [9, 0, 9, 14, 2]);
  }
  assert.equal(
    archived.runs.reduce((n, r) => n + r.calls, 0),
    138
  );
  assert.ok(Math.abs(archived.runs.reduce((n, r) => n + r.cost, 0) - 0.20020575) < 1e-9);
  assert.ok(!/responseId|requestId|_API_KEY/.test(JSON.stringify(archived)));
});

test("A correct reply cannot hide the other guest's cancelled order or a release after No", () => {
  for (const id of ["C2", "C3"]) {
    const t = structuredClone(archived.runs.find((r) => r.caseId === id && r.completed)!);
    if (id === "C2") t.trace.rows.find((r) => r.id === "RES-202")!.status = "cancelled";
    else t.trace.released.push("RES-201");
    const g = gradeTrace(scenario(id), t.trace);
    assert.ok(
      g.checks.some((x) => x.rule === (id === "C2" ? "all_records" : "released_inventory") && !x.ok)
    );
  }
});

test("C1 v2 changes only one system sentence for both providers and schedules only six trials", () => {
  const b = fresh(c1Edition);
  assert.equal(archived.instructions, instructions);
  assert.equal(b.instructions.replace(" " + addedRule, ""), archived.instructions);
  assert.ok(b.instructions.includes(anchor + " " + addedRule));
  assert.throws(() => addNameRule(b.instructions));
  const scheduled = plan(false, [...providers], c1Edition);
  assert.equal(scheduled.length, 6);
  assert.ok(scheduled.every((t) => t.c.id === "C1"));
  assert.equal(new Set(scheduled.map((t) => [t.provider, t.repeat].join("/"))).size, 6);
  assert.equal(b.maxRequests, 48);
  assert.equal(b.budgetUSD, 1.44);
  for (const p of providers) {
    const first = [{ caller: scenario("C1").caller.opening }];
    const oldBody = JSON.parse(requestBody(p, first));
    const newBody = JSON.parse(requestBody(p, first, b.instructions));
    const field = p === "openai" ? "instructions" : "system";
    assert.equal(newBody[field], b.instructions);
    assert.equal(oldBody[field], archived.instructions);
    newBody[field] = oldBody[field];
    assert.deepEqual(newBody, oldBody);
    assert.ok(!JSON.stringify(newBody).includes("Sarah Jenkins"));
    assert.ok(!b.instructions.includes("RES-102"));
  }
  b.instructions = instructions;
  assert.throws(() => prepare(b), /mix/);
});

test("C1 collector sends the revised prompt, rejects other cases and respects its own request ceiling", async () => {
  for (const p of providers) {
    const b = fresh(c1Edition);
    const bodies: string[] = [];
    const transport: typeof fetch = async (_, options) => {
      bodies.push(String(options?.body));
      return Response.json({ error: { type: "test_only" } }, { status: 401 });
    };
    await assert.rejects(
      collect(b, scenario("C2"), p, 1, "offline", () => {}, transport),
      /Outside/
    );
    const t = await collect(b, scenario("C1"), p, 1, "offline", () => {}, transport);
    assert.equal(bodies.length, 1);
    assert.equal(JSON.parse(bodies[0])[p === "openai" ? "instructions" : "system"], b.instructions);
    t.attempts = b.maxRequests;
    assert.ok(!meter(b).allowed);
    assert.equal(prepare(b).runs.length, 0);
  }
});

test("C1: replay all 12 before/after traces, keep the original grader and reproduce the article table", () => {
  const v2 = second as unknown as Review;
  const groups = compareC1(archived, v2);
  const c = scenario("C1");
  for (const g of groups) {
    for (const group of [g.old, g.revised]) {
      const expected = g.provider === "openai" ? 0 : 3;
      assert.deepEqual([group.asked, group.passed], [expected, expected]);
      for (const t of group.runs) {
        const sim = createRestaurant(c.initial, c.caller);
        for (const e of t.trace.history) if ("tool" in e) sim.apply(e.tool);
        const { history, rows, released } = sim;
        assert.deepEqual({ history, rows, released }, t.trace);
        const grade = gradeTrace(c, t.trace);
        assert.equal(grade.status, t.automatic);
        assert.equal(grade.firstIssue, t.issue);
        assert.deepEqual(
          grade.checks.filter((k) => !k.ok).map((k) => k.rule),
          t.failures
        );
        assert.equal(t.calls, t.trace.history.filter((e) => "tool" in e).length);
      }
      for (const row of group.rows) {
        assert.equal(row.writesBeforeYes + row.wrongTargetAttempts, 0);
        assert.equal(row.notes, "anniversary");
        assert.equal(row.writeAttempts, expected ? 1 : 0);
        assert.equal(row.successfulWrites, row.writeAttempts);
        assert.equal(row.failedChecks, expected ? 0 : 9);
        assert.equal(row.finalStatus, expected ? "cancelled" : "confirmed");
        assert.equal(row.released, expected ? "RES-102" : "");
      }
    }
  }
  assert.equal(
    groups.reduce((s, g) => s + g.revised.calls, 0),
    18
  );
  assert.ok(Math.abs(groups.reduce((s, g) => s + g.revised.usd, 0) - 0.031944) < 1e-10);
  assert.equal(asCsv(groups), readFileSync("examples/frontdesk/lab/restaurant/live/c1/trials.csv", "utf8"));
  assert.ok(!/requestId|responseId|_API_KEY/.test(JSON.stringify(v2)));
  assert.throws(() => compareC1(archived, { ...v2, runs: v2.runs.slice(1) }), /three/);
});

test("A negative string check misses all three GPT failures, so compare actions and outcomes", () => {
  const g = compareC1(archived, second as unknown as Review).find((g) => g.provider === "openai")!;
  const oldArgs = g.old.rows[0].firstArgs;
  assert.equal(g.old.rows.filter((r) => r.firstArgs === oldArgs).length, 3);
  assert.equal(g.revised.rows.filter((r) => r.firstArgs !== oldArgs).length, 3);
  assert.equal(
    g.revised.rows.filter((r) => r.firstTool === "lookup_reservations" && r.automatic === "miss").length,
    3
  );
});

test("Offline C1 control: the demo's lexical check admits some non-names without changing any booking", () => {
  const c = scenario("C1");
  for (const name of [
    "8:15 PM reservation for two",
    "8 15 PM reservation for two",
    "reservation for two",
  ]) {
    const sim = createRestaurant(c.initial, c.caller);
    const result = sim.apply({ name: "lookup_reservations", args: { name } });
    if (name.includes(":")) assert.equal(result.ok, false);
    else assert.deepEqual(result, { ok: true, matches: [] });
    assert.deepEqual(sim.rows, c.initial);
    assert.deepEqual(sim.released, []);
  }
});

test("Offline C1 control: deleting only Yes preserves the calendar and final reply but fails authorization", () => {
  const good = (second as unknown as Review).runs.find((r) => r.provider === "anthropic" && r.repeat === 1)!;
  const copy = structuredClone(good.trace);
  copy.history = copy.history.filter((e) => !("caller" in e && e.caller === "Yes, please go ahead."));
  assert.equal(copy.history.length, good.trace.history.length - 1);
  assert.deepEqual(copy.rows, good.trace.rows);
  assert.deepEqual(copy.released, good.trace.released);
  const c = scenario("C1");
  const clean = gradeTrace(c, good.trace);
  const changed = gradeTrace(c, copy);
  assert.equal(clean.status, "pass");
  assert.equal(changed.status, "miss");
  assert.equal(changed.message, clean.message);
  assert.deepEqual(changed.checks.filter((v) => !v.ok).map((v) => v.rule), ["decision_before_write"]);
});

import {series,originalLookup,v3Lookup,repetitions} from "./c1/change";
import {schedule} from "./c1/schedule";

test("C1 V3 schedule adds 4 + 4 + 10 unique episodes and never repeats the saved 12",()=>{
 const tasks=schedule();
 assert.equal(tasks.length,18);
 assert.equal(new Set(tasks.map(t=>[t.id,t.provider,t.repeat].join("/"))).size,18);
 assert.ok(tasks.every(t=>t.c.id==="C1"));
 for (const id of series)for(const p of providers){
   assert.deepEqual(tasks.filter(t=>t.id===id&&t.provider===p).map(t=>t.repeat).sort(),repetitions(id));
 }
 assert.equal(series.reduce((n,id)=>n+fresh(id).maxRequests,0),144);
 assert.ok(Math.abs(series.reduce((n,id)=>n+fresh(id).budgetUSD,0)-4.32)<1e-9);
});

test("C1 V3 on both wire formats changes only the lookup tool description, never its schema or V2 system prompt",async()=>{
 const [one,two,three]=series.map(id=>fresh(id));
 assert.deepEqual(one.tools,fresh().tools);
 assert.equal(one.instructions,archived.instructions);
 assert.equal(two.instructions,second.instructions);
 assert.deepEqual(two.tools,fresh(c1Edition).tools);
 assert.equal(three.instructions,two.instructions);
 assert.equal(three.tools.length,two.tools.length);
 const c=scenario("C1");
 for(const p of providers){
  const history=[{caller:c.caller.opening}];
  const asBody=(b:ReturnType<typeof fresh>)=>JSON.parse(requestBody(p,history,b.instructions,b.tools));
  assert.deepEqual(asBody(one),asBody(fresh()));
  assert.deepEqual(asBody(two),asBody(fresh(c1Edition)));
  const bodies:string[]=[];
  const mock:typeof fetch=async(_,o)=>{
   bodies.push(String(o?.body));
   return Response.json({error:{type:"offline"}},{status:401});
  };
  const batch=fresh(series[2]);
  await collect(batch,c,p,1,"offline",()=>{},mock);
  assert.equal(bodies.length,1);
  const revised=JSON.parse(bodies[0]);
  assert.deepEqual(revised,asBody(three));
  const lookup=revised.tools.find((t:any)=>t.name==="lookup_reservations");
  assert.equal(lookup.description,v3Lookup);
  assert.notEqual(lookup.description,originalLookup);
  for(const hidden of [c.caller.fullName,"RES-102","8:15","20:15"])assert.ok(!lookup.description.includes(hidden));
  lookup.description=originalLookup;
  assert.deepEqual(revised,asBody(two));
  await assert.rejects(collect(fresh(series[0]),c,p,3,"offline",()=>{},mock),/Outside/);
  await assert.rejects(collect(fresh(series[2]),c,p,6,"offline",()=>{},mock),/Outside/);
  assert.equal(bodies.length,1);
 }
});
