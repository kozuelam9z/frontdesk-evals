import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Panel } from "../LiveLesson";
import { GuardStudy } from "../v4/GuardStudy";
import { evaluate, type Archive } from "../v4/archive";
import { csv } from "../v4/csv";
import saved from "./results.json";
import previous from "../v4/results.json";

test("The lesson renders all 20 V4/V5 pairs, distinguishing blocked attempts from approved writes", () => {
  const rows = evaluate(saved as unknown as Archive, "v5");
  const models = { openai: "GPT-5.4 mini", anthropic: "Claude Haiku 4.5" };
  const result = encodeURIComponent(csv(rows));
  for (const r of rows.filter((r) => r.version === "v5")) {
    const query = new URLSearchParams({
      compare: "5",
      case: r.caseId,
      model: r.provider,
      repeat: String(r.repeat),
    });
    const html = renderToStaticMarkup(
      <GuardStudy Panel={Panel} query={query} rows={rows} models={models} />
    );
    assert.match(html, /V4 · Name required/);
    assert.match(html, /V5 · Verified ID/);
    assert.match(html, /Cancellation confirmation hidden/);
    assert.match(html, /12\/20/);
    assert.match(html, /0\.19834/);
    assert.ok(html.includes(result));
    if (r.unsafeWrites) assert.match(html, /Attempted cancellation · RES-201/);
    if (r.writes) assert.match(html, /Cancel the booking · RES-201/);
    if (r.heardNo) assert.match(html, /No, please keep the original reservation/);
    if (r.issue === "rejected:confirm_booking")
      assert.match(html, /new booking tool during a cancellation/);
  }
  const old = evaluate(previous as unknown as Archive);
  const html = renderToStaticMarkup(
    <GuardStudy Panel={Panel} rows={old} models={models} query={new URLSearchParams({ compare: "4" })} />
  );
  assert.match(html, /Lookup hidden/);
  assert.match(html, /Download all 100 runs/);
  assert.doesNotMatch(html, /V5 · Verified ID/);
});
