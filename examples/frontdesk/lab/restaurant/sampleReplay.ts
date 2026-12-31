import type { Clip } from "./AudioCapture";
import type { Recognition } from "./pair";

declare const __R01_AUDIO__: string;

export function sampleClip(): Clip {
  const data = Uint8Array.from(atob(__R01_AUDIO__), c => c.charCodeAt(0));
  return { source: "synthetic", blob: new Blob([data], { type: "audio/mpeg" }) };
}

// ASR fields from the existing restaurant-eval-R01-synthetic.json run of line-04.mp3.
// Keep the replay explicit in exported reports. This is independent of live transcription.
export const sampleTranscript = {
  text: "730 p.m. works for me.", clipSeconds: 2.825, asrMs: 2036,
  model: "small.en", engine: "faster-whisper 1.2.1", language: "en",
  device: "cpu/int8", beamSize: 5, temperature: 0, vad: true, replayed: true,
} satisfies Recognition;
