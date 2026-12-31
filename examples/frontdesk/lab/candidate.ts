import { plan, type Session, type Decision } from "../agent/session";
import type { Turn } from "../agent/planner";

// Experimental local planner only. Both sides must parse to the same single
// field, and the old value must agree with the pending offer.
// No fixture, target or expected answer reaches this code.
const fields = ["time", "service", "stylist"] as const;
function singleField(turn: Turn) {
  if (turn.intent !== "request" || turn.guests != null || turn.day != null || turn.code) return;
  const keys = fields.filter((k) => turn[k] != null);
  if (keys.length === 1) return keys[0];
}

function correctedTurn(s: Session, input: string, original: Turn): Turn | undefined {
  if (s.phase !== "confirm" || !s.pending || original.intent !== "request") return;
  const parts = input
    .trim()
    .replace(/^yes[,\s]+(?:but\s+)?/i, "")
    .split(/\binstead of\b/i);
  if (parts.length !== 2 || /\b(?:between|or|either|not|except)\b/i.test(input)) return;

  // "Make it A instead of B" and "Instead of B, make it A".
  const [old, next, extra] = parts[0].trim() ? [parts[1], parts[0]] : parts[1].split(",");
  if (!old?.trim() || !next?.trim() || extra !== undefined) return;
  const previous = plan(s, old).turn;
  const replacement = plan(s, next).turn;
  const key = singleField(previous);
  if (!key || key !== singleField(replacement) || key !== singleField(original)) return;
  if (previous[key] !== s.draft[key] || previous[key] === replacement[key]) return;
  return { ...original, [key]: replacement[key] };
}

export function candidate(s: Session, input: string): Decision {
  const before = performance.now();
  const original = plan(s, input);
  const update = correctedTurn(s, input, original.turn);
  return {
    ...original,
    ms: performance.now() - before,
    model: update ? "local-rules+instead-of" : "local-rules",
    turn: update ?? original.turn,
  };
}
