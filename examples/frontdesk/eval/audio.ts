import { readFileSync } from "node:fs";
import { transcribe, propose } from "../agent/openai";
import { context, type Session } from "../agent/session";
import { wordEdits } from "./word-edits";
export { wordEdits };

/** The audio track passes only recognition output into planning. The scorer alone sees the reference. */
export const recordedCases = ["R01", "S01", "C01"];
export async function audioTurn(s: Session, reference: string) {
  const map = JSON.parse(readFileSync(new URL("../audio/lines.json", import.meta.url), "utf8")) as Record<
    string,
    string
  >;
  const file = map[reference];
  if (!file) throw Error("No recorded audio for that turn.");
  const clip = readFileSync(new URL("../audio/" + file, import.meta.url));
  const start = performance.now(),
    text = await transcribe(clip, "audio/mpeg");
  const recognition = { reference, text, ms: performance.now() - start, ...wordEdits(reference, text) };
  const decision = await propose({ ctx: context(s), text });
  return { ...decision, recognition };
}
