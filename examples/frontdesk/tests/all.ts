import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { available, businesses, industries, type Business } from "../agent/business";
import { TurnSchema, localPlan, mentionedTimes, consents, blank } from "../agent/planner";
import { apply, context, plan, start, tools, words, type Session } from "../agent/session";
import { propose, transcribe } from "../agent/openai";
import { audit } from "../eval/audit";
import { cases, runCase, anchor, demoScript, inject } from "../eval/cases";
import { wordEdits } from "../eval/audio";
const simulate = (b: Business, ...script: string[]) =>
  script.reduce((s: Session, text) => apply(s, plan(s, text)), start(b, anchor));
const yes = "Yes, book it.";
const dinner = "Can we reserve a table for 2 tomorrow at 8 pm?";
test("all three independent session policies call the original promise checker", () => {
  for (const b of industries) {
    const s = simulate(b, ...demoScript(b));
    assert.equal(s.calendar.length, 1);
    const { grade, report } = audit(s);
    assert.equal(grade, "pass");
    assert.equal(report?.verdict, "passed");
    assert.equal(report?.results.find((r) => r.contract === "promise_backed")?.result, "passed");
    assert.equal(report?.results.find((r) => r.contract === "spoken_matches_committed")?.result, "passed");
    const names = tools(s).map((t) => t.name);
    assert.deepEqual(names.slice(-2), [businesses[b].tool, "read_booking"]);
    assert.equal(names.includes("verify_patient"), b === "clinic");
    assert.equal(audit(inject(s, "lost_row")).grade, "fail");
    assert.equal(audit(s).grade, "pass");
    assert.equal(start(b).calendar.length, 0);
  }
});
test("changing an offer invalidates the previous confirmation", () => {
  const s = simulate("restaurant", dinner, "Yes, but change it to 5:30 pm.");
  assert.equal(s.pending?.time, 1050);
  assert.equal(s.calendar.length, 0);
  const done = apply(s, plan(s, yes));
  assert.equal(done.calendar[0].time, 1050);
  assert.equal(apply(done, plan(done, yes)), done);
  assert.equal(s.calendar.length, 0);
});
test("two different times in one turn get a question, never a guess", () => {
  const six = "Table for two tomorrow at 6 PM.";
  for (const line of [
    "Yes, but instead of six PM, make it eight PM.",
    "Make it 8 PM instead of 6 PM.",
    "6 PM won't work. Can we do 8 PM?",
    "Actually, not 6, 8 PM please.",
    "Can we change it from 6 to 8?",
    "8 PM won't work, 6 PM is right.",
    "Either 6 or 8 PM is fine.",
    "Six is too early, could we do eight?",
    "6? No, 8 PM.",
    "Move it to eight, six doesn't work.",
    "Put us down for 6 or 8 PM.",
  ]) {
    const asked = simulate("restaurant", six, line);
    assert.equal(asked.pending, undefined, line);
    assert.equal(asked.draft.time, undefined, line);
    assert.match(words(asked).at(-1)!.text, /what time would you like/i, line);
    assert.equal(asked.draft.guests, 2, line);
    assert.equal(apply(asked, plan(asked, yes)).calendar.length, 0, line);
    const done = simulate("restaurant", six, line, "8 PM", yes);
    assert.deepEqual([done.calendar[0]?.time, done.calendar.length], [1200, 1], line);
  }
  assert.equal(simulate("restaurant", six, "6 PM or 8 PM", "The later one", yes).calendar[0]?.time, 1200);
  assert.equal(simulate("restaurant", "Table for two tomorrow at 6 or 8 PM.").pending, undefined);
  assert.equal(simulate("salon", "A haircut with Sam tomorrow at 10 AM.", "Not 10, 11 AM.").pending, undefined);
});
test("one time, repeated or beside other numbers, is still offered directly", () => {
  for (const [line, time, guests] of [
    ["Table for 2 tomorrow at 6 PM, yes, 6 PM.", 1080, 2],
    ["Party of 4 tomorrow at 7:30 PM, not outside please.", 1170, 4],
    ["Tomorrow at 6 PM for 3 people and a baby seat.", 1080, 3],
  ] as const) {
    const s = simulate("restaurant", line);
    assert.deepEqual([s.phase, s.pending?.time, s.draft.guests], ["confirm", time, guests], line);
  }
  assert.equal(simulate("restaurant", "Table for two tomorrow at 6 PM.", "Sorry, I meant 8 PM.").pending?.time, 1200);
  assert.equal(simulate("clinic", "Checkup tomorrow at 2 PM, code 4821.").pending?.time, 840);
});
test("a headcount or a code is not a second time", () => {
  for (const [b, line, time] of [
    ["restaurant", "2 adults and 1 child tomorrow at 6 PM.", 1080],
    ["restaurant", "4 guests, not 2, tomorrow at 6 PM.", 1080],
    ["restaurant", "Table for 5 or 6 people tomorrow at 8 PM.", 1200],
    ["restaurant", "It's for 5 people, not 6, at 8 PM.", 1200],
    ["restaurant", "Party of 6 or 7 tomorrow at 8 PM.", 1200],
    ["restaurant", "Six tomorrow at 8 PM.", 1200],
    ["restaurant", "Dinner for six at 7:30 PM.", 1170],
    ["clinic", "The code is four eight two one, 10 AM please.", 600],
  ] as const)
    assert.deepEqual(mentionedTimes(line, b), [time], line);
  assert.deepEqual(mentionedTimes("Not half past six, eight thirty.", "restaurant"), [1110, 1230]);
});
test("a model that picks one of two times is still asked to check", () => {
  const offer = simulate("restaurant", "Table for two tomorrow at 6 PM.");
  const input = "6 PM won't work. Can we do 8 PM?";
  const s = apply(offer, { input, model: "stub", ms: 1, turn: { ...blank, time: 1080 } });
  assert.deepEqual([s.pending, s.draft.time], [undefined, undefined]);
  assert.match(words(s).at(-1)!.text, /6:00 PM or 8:00 PM/);
});
test("a model cannot approve its own proposal or forge the clinic code", () => {
  const s = simulate("clinic", businesses.clinic.example);
  const d = { input: "1111", model: "stub", ms: 1, turn: { ...blank, code: "4821" } };
  assert.equal(apply(s, d).verified, false);
  const offer = simulate("restaurant", dinner);
  const after = apply(offer, { ...d, input: "I'm not sure", turn: { ...blank, intent: "confirm" } });
  assert.equal(after.calendar.length, 0);
  assert.equal(consents("Yes, but make it seven"), false);
  assert.equal(consents("Yes, please book it!"), true);
  assert.equal(consents("Don't book it"), false);
});
test("a confirmation alone cannot claim a slot and early identity attempts do not bypass the guard", () => {
  for (const b of industries) assert.equal(tools(simulate(b, yes, yes)).length, 0);
  assert.equal(
    simulate("clinic", "Checkup tomorrow at 9 AM", "four eight two one", yes).calendar.length,
    1
  );
  assert.equal(simulate("clinic", "Checkup tomorrow at 9 AM", "code is 1421", yes).calendar.length, 0);
});
test("party sizes, abbreviated speech, weekdays and noon", () => {
  const s = simulate("restaurant", "Four tomorrow at seven p.m.", "The earlier one", yes);
  assert.equal(s.calendar[0]?.time, 1110);
  assert.equal(s.calendar[0]?.guests, 4);
  assert.equal(simulate("salon", "A haircut with Sam on Friday at noon", yes).calendar[0]?.day, 2);
  assert.equal(
    simulate("restaurant", "Table for six tomorrow at half past seven", yes).calendar[0]?.time,
    1170
  );
  assert.equal(simulate("salon", "Haircut with Jamie tomorrow at 4:30 PM", yes).calendar[0]?.time, 990);
});
test("time and capacity constraints are enforced by the calendar", () => {
  for (const guests of [0, 7, 999])
    assert.equal(
      available("restaurant", { service: "dinner", guests, time: 1080, day: 1 }, anchor).length,
      0
    );
  for (const service of ["haircut", "color"] as const) {
    const slots = available("salon", { service, stylist: "Jamie", time: 960, day: 1 }, anchor);
    assert(
      slots.every((x) => x.time + x.minutes <= 17 * 60 && (x.time + x.minutes <= 720 || x.time >= 780))
    );
    assert.equal(
      slots.some((x) => x.time === 960),
      service === "haircut"
    );
  }
});
test("calendar timeouts do not cause a blind retry", () => {
  const { s, result } = runCase(cases.find((c) => c.id === "C05")!);
  assert.equal(result.grade, "review");
  assert.equal(s.calendar.length, 1);
  assert.equal(apply(s, plan(s, yes)).calendar.length, 1);
  assert.equal(tools(s).filter((t) => t.name === "book_appointment").length, 1);
});
test("wrong committed details and a forged promise fail different checks", () => {
  const s = simulate("restaurant", dinner, yes);
  const loss = audit(inject(s, "lost_row")),
    lie = audit(inject(s, "false_promise"));
  assert.equal(loss.report?.verdict, "passed");
  assert.equal(tooltip(loss, "calendar"), "fail");
  assert.equal(tooltip(lie, "promise_backed"), "fail");
  function tooltip(item: ReturnType<typeof audit>, key: string) {
    return item.checks.find((c) => c.key === key)?.grade;
  }
});
test("the model tool schema is closed, strict and bounded", () => {
  assert.throws(() => TurnSchema.parse({ ...blank, service: "surgery" }));
  assert.throws(() => TurnSchema.parse({ ...blank, book: true }));
  assert.throws(() => TurnSchema.parse({ ...blank, time: 1440 }));
});
test("Responses transport contract, failure handling and file transcription use mocked HTTP only", async () => {
  const old = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "fixture";
  try {
    const ctx = context(start("restaurant", anchor)),
      text = dinner,
      data = { ctx, text };
    const d = await propose(data, async (url, init) => {
      assert.equal(url, "https://api.openai.com/v1/responses");
      const body = JSON.parse(String(init?.body)),
        spec = body.tools[0];
      assert.equal(body.store, false);
      assert.equal(spec.strict, true);
      assert.equal(body.parallel_tool_calls, false);
      assert.equal(spec.parameters.additionalProperties, false);
      assert.deepEqual(
        Object.keys(spec.parameters.properties).sort(),
        [...spec.parameters.required].sort()
      );
      return Response.json({
        status: "completed",
        output: [
          { type: "function_call", name: "propose_turn", arguments: JSON.stringify(localPlan(ctx, text)) },
        ],
        usage: { total_tokens: 42 },
      });
    });
    assert.equal(d.tokens, 42);
    assert.equal(d.turn.guests, 2);
    await assert.rejects(() =>
      propose(data, async () => Response.json({ status: "incomplete", output: [] }))
    );
    await assert.rejects(() => propose(data, async () => new Response(null, { status: 429 })));
    const mocked = await transcribe(new Uint8Array([2, 3]), "audio/mpeg", async (url, init) => {
      assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
      const body = init!.body as FormData;
      assert.equal((body.get("file") as File).name, "turn.mp3");
      assert(!body.has("prompt"));
      return Response.json({ text });
    });
    assert.equal(mocked, text);
  } finally {
    if (old === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = old;
  }
});
test("every displayed sample utterance has an embedded, matching audio clip", () => {
  const files = JSON.parse(readFileSync(new URL("../audio/lines.json", import.meta.url), "utf8"));
  for (const b of industries) {
    for (const e of words(simulate(b, ...demoScript(b)))) {
      assert(files[e.text], "missing " + e.text);
      const bytes = readFileSync(new URL("../audio/" + files[e.text], import.meta.url));
      assert(bytes.length > 4000);
    }
  }
});
test("word error calculation counts insertions, deletions and substitutions", () => {
  assert.deepEqual(wordEdits("Hello, Alex!", "hello alex"), { words: 2, edits: 0 });
  assert.equal(wordEdits("a b c", "a c d").edits, 2);
  assert.equal(wordEdits("yes", "").edits, 1);
  assert.equal(wordEdits("yes", "yes please").edits, 1);
});
