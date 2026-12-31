import { plan, tools, type Decision, type Session } from "../../agent/session";
import { cases } from "../../eval/cases";
import { wordEdits } from "../../eval/word-edits";
import { candidate } from "../candidate";
import { replay, trials, type Trial } from "../experiment";

const sample = cases.find((c) => c.id === "R01")!;
export const warmup: Trial = {
  id: sample.id,
  business: "restaurant",
  group: "custom",
  first: sample.script[0],
  correction: sample.script[1],
  from: { value: 1140, phrase: "7 PM", expected: { guests: 4, time: 1140 } },
  openingAlternatives: [1170, 1110],
  goal: {
    value: 1170,
    phrase: "7:30 PM",
    expected: { guests: 4, service: "dinner", time: 1170, minutes: 90 },
  },
};

export const lessons = [
  ...trials
    .filter((t) => t.business === "restaurant" && t.group === "pairs")
    .map((t) => ({
      ...t,
      correction: t.correction.replace(/6 PM/g, "six PM").replace(/8 PM/g, "eight PM"),
    })),
  warmup,
];

export const warmupIndex = lessons.indexOf(warmup);
export function nextLesson(index: number) {
  return index + 1 < warmupIndex ? index + 1 : 0;
}

export type Recognition = {
  replayed?: boolean;
  text: string;
  clipSeconds: number;
  asrMs: number;
  model: string;
  engine: string;
  language: string;
  device: string;
  beamSize: number;
  temperature: number;
  vad: boolean;
};
export type Source = "microphone" | "file" | "synthetic";

// A scoring convention only. Never feed normalized text into either planner.
export function scoringText(s: string) {
  return s
    .toLowerCase()
    .replace(/(\d)([ap])(?=\.?\s*m\b)/g, "$1 $2")
    .replace(/\b([ap])\.?\s*m\b\.?/g, "$1m")
    .replace(/\bsix\b/g, "6")
    .replace(/\beight\b/g, "8")
    .replace(/\bseven thirty\b/g, "7 30");
}

// Each update is local to this experiment. Neither sees the goal or the clean transcript.
export function spokenPlanner(s: Session, input: string): Decision {
  const before = performance.now();
  if (s.business !== "restaurant") return plan(s, input);
  let normalized = input,
    name = "local-rules";
  if (s.phase === "choose") {
    // Only interpret a compact time with an explicit AM/PM that was just offered.
    normalized = input.replace(/\b(1[0-2]|[1-9])([0-5]\d)\s*([ap])\.?m\b\.?/gi, (match, h, m, period) => {
      const time = ((Number(h) % 12) + (period.toLowerCase() === "p" ? 12 : 0)) * 60 + Number(m);
      return s.alternatives.includes(time) ? h + ":" + m + " " + period + "m" : match;
    });
    if (normalized !== input) name = "offered-compact-time";
  }
  if (s.phase === "confirm") {
    // Preserve the older adapter's guard on the old value. The spoken pivot
    // "make it" can mark the boundary even when an ASR supplies no comma.
    normalized = input
      .replace(/(\d)([ap]\.?m\b)/gi, "$1 $2")
      .replace(/(\binstead of\s+[^,]+?)\s+make it\b/i, "$1, make it");
  }
  const d = s.phase === "confirm" ? candidate(s, normalized) : plan(s, normalized);
  return {
    ...d,
    input,
    model: d.model === "local-rules" ? name : "spoken-replacement",
    ms: performance.now() - before,
  };
}

export function run(t: Trial, input: string, planner = plan) {
  if (!input.trim()) throw Error("There is no transcript to score.");
  const result = replay({ ...t, correction: input }, planner);
  return { ...result, writes: tools(result.trace).filter((e) => e.name === "reserve_table").length };
}

export function pair(t: Trial, asr: Recognition, source: Source) {
  if (source === "synthetic" && t.id !== warmup.id) throw Error("The synthetic sample is only for R01.");
  const { edits, words } = wordEdits(scoringText(t.correction), scoringText(asr.text));
  const test = (planner: typeof plan) => ({
    text: run(t, t.correction, planner),
    voice: run(t, asr.text, planner),
  });
  return {
    version: 1,
    trial: t,
    source,
    asr,
    wer: { edits, words, rate: edits / words },
    original: test(plan),
    revised: test(spokenPlanner),
  };
}
export type Pair = ReturnType<typeof pair>;
export type Run = ReturnType<typeof run>;

export function diagnosis(p: Pair) {
  const { text, voice } = p.original;
  if (text.ok && voice.ok)
    return "Both paths met the goal. The wording difference in the transcript did not change this booking. One sample cannot show that other phrasings are reliable.";
  if (!text.ok && !voice.ok)
    return text.parsed === voice.parsed
      ? "The reference text fails on its own, and both paths parsed the same time. Check the shared time parser first. This would still fail even if the transcript were exact."
      : "The text path already fails, and the transcript changed the parsed value. Find why the reference text failed, then analyze the transcript separately.";
  if (!text.ok && voice.ok)
    return "The voice path happened to pass while the text path failed. Check whether the transcript dropped the old time or changed the word order. One run cannot show that speech is better.";
  if (text.parsed !== voice.parsed)
    return "Only the voice path failed. The two paths already diverged when the time was parsed. Replay the clip and check numbers, negations, and time formats. Decide whether the meaning changed or the program cannot read another spelling.";
  return "Both paths parsed the same time. Open the tool record and check party size, date, confirmation, and the final write in that order.";
}
