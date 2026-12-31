import { isDeepStrictEqual as equal } from "node:util";
import { providers, requestBody } from "../providers";
import { idFor, paired, type Slot as PairedSlot, type Run as PairedRun } from "../paired";
import type { Event } from "../protocol";
import { casesFor, newStudy, prompt, schedule, simulator } from "../v4/study";
import { menu } from "../v8/change";
import { lines, type Key, type VoiceInput } from "./lines";

export type Arm = "text" | "voice";
export type Slot = PairedSlot<Arm>;
export type Run = PairedRun<Arm>;
export { idFor };
export const slots = providers.flatMap((provider) =>
  schedule(provider, "v8").map(({ version, ...s }): Slot => ({
    ...s,
    arm: version === "v8" ? "voice" : "text",
  }))
);
export function fresh() {
  const { trials, ...meta } = newStudy("v8");
  return {
    ...meta,
    edition: "restaurant-cancellation-v9",
    track: "v8-text-vs-local-stt",
    lines,
    recording: undefined as VoiceInput | undefined,
    trials: [] as Run[],
  };
}
export type Batch = ReturnType<typeof fresh>;
export function validateInput(input: VoiceInput) {
  if (
    input?.edition !== "restaurant-v9" ||
    input.speakerConfirmed !== true ||
    !Number.isFinite(Date.parse(input.savedAt)) ||
    !input.clips ||
    Object.keys(input.clips).length !== 5
  )
    throw Error("An approved five-line set is required.");
  const ids = new Set<string>();
  for (const { key } of lines) {
    const clip = input.clips[key];
    if (
      !clip ||
      !/^([a-f0-9]{24})$/.test(clip.id) ||
      ids.has(clip.id) ||
      !["microphone", "file"].includes(clip.source) ||
      clip.replayed ||
      typeof clip.text !== "string" ||
      !clip.text.trim() ||
      clip.text.length > 500 ||
      !(Number.isFinite(clip.clipSeconds) && clip.clipSeconds >= 0.25 && clip.clipSeconds <= 20) ||
      !Number.isSafeInteger(clip.asrMs) ||
      clip.asrMs < 0 ||
      clip.model !== "small.en" ||
      !clip.engine.startsWith("faster-whisper ") ||
      clip.engine !== input.clips.opening.engine ||
      clip.language !== "en" ||
      clip.device !== "cpu/int8" ||
      clip.temperature !== 0 ||
      clip.beamSize !== 5 ||
      clip.vad !== true
    )
      throw Error("Invalid recording for " + key);
    ids.add(clip.id);
  }
}
export function keyFor(s: string): Key {
  const line = lines.find((l) => l.text === s);
  if (!line) throw Error("Unexpected scripted answer");
  return line.key;
}
// Transform only emitted caller turns. In particular, never append a future Yes or No.
export const observe =
  (input?: VoiceInput) =>
  (history: Event[]): Event[] =>
    input
      ? history.map((e) => ("caller" in e ? { caller: input.clips[keyFor(e.caller)].text } : e))
      : history;
export const scenario = (slot: Slot) => {
  const c = casesFor("v8").find((c) => c.id === slot.caseId);
  if (!c) throw Error("Unsupported script");
  return c;
};
export function session(slot: Slot, input?: VoiceInput) {
  if (slot.arm === "voice" && !input) throw Error("No confirmed recording");
  const render = observe(slot.arm === "voice" ? input : undefined);
  const sim = simulator(scenario(slot), "v8", render);
  const next = () => {
    const history = render(sim.trace.history);
    const definitions = menu("v8", history);
    return {
      history,
      definitions,
      offered: definitions.map((t) => t.name),
      body: requestBody(slot.provider, history, prompt, definitions),
    };
  };
  return { sim, next };
}
const runner = (input?: VoiceInput) => paired(slots, (s) => session(s, input));
export const restore = (run: Run, input?: VoiceInput) => runner(input).restore(run);
export function validate(batch: Batch) {
  const { recording, trials, ...metadata } = batch;
  const { recording: _recording, trials: _trials, ...frozen } = fresh();
  if (!equal(metadata, frozen)) throw Error("Changed V9 settings.");
  if (recording) validateInput(recording);
  runner(recording).validateTrials(trials);
}
export async function collect(
  batch: Batch,
  slot: Slot,
  key: string,
  save: () => void,
  stopped: () => boolean,
  transport = fetch
) {
  return runner(batch.recording).collect(batch, slot, key, save, stopped, transport);
}
