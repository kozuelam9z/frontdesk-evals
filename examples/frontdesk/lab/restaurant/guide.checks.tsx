import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup as render } from "react-dom/server";
import { ActivityHeader, ActivityNav, Guide, activities } from "./Guide";
import { pair, warmup } from "./pair";
import { sampleTranscript } from "./sampleReplay";

test("The restaurant guide offers a single sample start and a direct path to each activity", () => {
  const html = render(<Guide />);
  const links = (markup: string) => [...markup.matchAll(/href="\?view=(\w+)"/g)].map(m => m[1]);
  const ids = ["sample", "llm", "failures", "grader", "metrics", "reliability", "regression"];
  assert.deepEqual(links(html), ["scenarios", ...ids, "voice"]);
  assert.match(html, /Start the sample/);
  assert.match(html, /No microphone required/);
  assert.match(html, /Play sample/);
  for (const [i, a] of activities.entries()) {
    assert.deepEqual(links(render(<ActivityHeader current={a.id} />)), ["guide"]);
    assert.deepEqual(links(render(<ActivityNav current={a.id} />)), [ids[i - 1] ?? "guide", ids[i + 1] ?? "guide"]);
  }
});

test("The R01 walkthrough uses the saved speech result and marks replays in the export", () => {
  const result = pair(warmup, sampleTranscript, "synthetic");
  assert.equal(result.asr.replayed, true);
  assert.equal(result.asr.text, "730 p.m. works for me.");
  assert.equal(result.original.text.ok, true);
  assert.equal(result.original.voice.row, undefined);
  assert.equal(result.revised.voice.row?.time, 1170);
  assert.equal(result.revised.voice.ok, true);
});
