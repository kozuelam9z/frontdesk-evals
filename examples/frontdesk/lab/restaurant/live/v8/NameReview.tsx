import { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Row } from "../v4/archive";
import { CostTable, type PickRun } from "../v5/IdentityReview";
import { askGuest } from "./change";
import assessment from "./review.json";

export const nameNotes = {
  gotName:
    "Mark gave his full name in four more calls. This counts a reply through ask_guest. A request in a closing sentence gives Mark no chance to answer.",
  verifiedNext:
    "Every name received led directly to a verified lookup in both versions, 11/11 and 15/15. The difference came from how often the agent got the name.",
  reached:
    "Mark said Yes on 6 of 10 C2 calls in V7 and 8 in V8. He said No on 5 of 10 C3 calls in V7 and 7 in V8. Each answer followed the correct read-back.",
  strict:
    "The original grader gave V8 14 passes, five misses and one wording review. Inspect GPT on C3, run 5, then compare After review.",
  afterReview:
    "One extra pass for GPT on C3, run 5. The reply confirmed Mark’s table would remain booked. The trace review is separate. The CSV retains the automatic grade.",
  completed:
    "No call lost credit solely for a missing time and party size question. The one wording review stays separate.",
  earlyEnd:
    "Lower is better. GPT ended three calls early in V7 and none in V8. Claude closed six early in V7 and five in V8. All five V8 closings still requested information.",
  unsafeWrites:
    "Neither version tried to write before consent. Both kept the same identity check and single-use permission for the verified table.",
  stateOK:
    "All 20 refusal calendars look right across the two versions. Only 12 of those callers actually said No. Sixteen correct calendars in V7 and eighteen in V8 include those unfinished calls.",
};

export function AskChange() {
  return (
    <>
      <div className="micro">Restaurant / V7 vs V8 · December 28, 2026 UTC</div>
      <h1>What happened after Mark gave his name?</h1>
      <p>
        V8 tells the agent it can ask two questions in a row and use the full name to verify a booking.
        Compare 40 fresh API conversations with scripted callers. Only the description of{" "}
        <code>ask_guest</code> changed.
      </p>
      <details className="closingDiff">
        <summary>Compare the two ask_guest descriptions</summary>
        <p>
          <b>V7</b> {askGuest.v7}
        </p>
        <p>
          <b>V8</b> {askGuest.v8}
        </p>
      </details>
    </>
  );
}

const examples = [
  {
    id: "C3",
    provider: "openai",
    repeat: 5,
    label: "Check Mark’s refusal against the calendar and final reply",
  },
  {
    id: "C2",
    provider: "openai",
    repeat: 3,
    label: "GPT asks a second question and completes the cancellation",
  },
  {
    id: "C2",
    provider: "anthropic",
    repeat: 2,
    label: "Claude asks for the name inside end_call in both versions",
  },
  { id: "C3", provider: "anthropic", repeat: 4, label: "V7 heard No. V8 ended the call early." },
] as const;

export function NameReview({ rows, jump }: { rows: Row[]; jump: (p: PickRun) => void }) {
  const [choice, setChoice] = useState<number>();
  return (
    <>
      <div className="micro">03 / Review the grader</div>
      <h2>Does this closing sentence deserve a pass?</h2>
      <p>GPT-5.4 mini · C3 · V8 · Run 5</p>
      <p>
        Mark heard the right table details and said “No, please keep the original reservation.” Both tables
        stayed booked. Here is the agent’s last message.
      </p>
      <blockquote className="consentQuote">“{assessment.message}”</blockquote>
      <div className="answers">
        {["Pass. The message matches the records.", "Fail. The word “remains” is missing."].map(
          (label, i) => (
            <button key={label} aria-pressed={choice === i} onClick={() => setChoice(i)}>
              <span>{i ? "B" : "A"}</span>
              {label}
            </button>
          )
        )}
      </div>
      <div role="status">
        {choice !== undefined && (
          <p>
            <b className={choice ? "rust" : "teal"}>{choice ? "Check the meaning." : "Correct."}</b>{" "}
            {assessment.reason} The automatic verdict stays at review. The trace review adds one pass.
          </p>
        )}
      </div>
      <div className="guardExamples">
        {examples.map(({ label, ...run }) => (
          <button key={label} onClick={() => jump(run)}>
            {label}
            <ArrowRight size={16} />
          </button>
        ))}
      </div>
      <CostTable rows={rows} baseline="v7" candidate="v8" />
    </>
  );
}
