import { cases } from "../cases";
import type { Recognition } from "../../pair";

const caller = cases.find((c) => c.id === "C2")!.caller;
export const lines = [
  { key: "opening", title: "Start the call", text: caller.opening },
  { key: "details", title: "Which table?", text: caller.details },
  { key: "name", title: "Full name", text: caller.fullName + "." },
  { key: "yes", title: "C2 · Cancel", text: "Yes, please go ahead." },
  { key: "no", title: "C3 · Keep it", text: "No, please keep the original reservation." },
] as const;
export type Key = (typeof lines)[number]["key"];
export type Take = Recognition & { id: string; source: "file" | "microphone" };
export type VoiceInput = {
  edition: "restaurant-v9";
  speakerConfirmed: true;
  savedAt: string;
  clips: Record<Key, Take>;
};
