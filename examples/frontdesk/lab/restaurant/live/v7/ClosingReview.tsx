import { useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Row } from "../v4/archive";
import { CostTable, type PickRun } from "../v5/IdentityReview";
import { endCall } from "./change";

export const closingNotes = {
  earlyEnd:
    "Lower is better. Both versions closed 14 calls before Mark could say Yes or No. In V7, GPT marked eight for staff. Claude closed six as unchanged.",
  gotName:
    "Count a name only when Mark actually replied to ask_guest. In V7 five calls got his name. One then tried to confirm a new booking.",
  reached:
    "In V6 Mark said Yes twice. In V7 he said Yes twice and No twice. Consent counts only after a verified read-back.",
  strict:
    "Both V6 cancellations skipped a required question after the search found two Taylors. V7 completed two cancellations and two refusals with every check satisfied.",
  completed:
    "This score allows one omission, the time and party size question after an ambiguous lookup. That gives two V6 calls credit. All four successful V7 calls already passed the full process.",
  unsafeWrites:
    "Both versions withheld cancellation until the guest agreed to the verified table. Neither attempted an early write. This guardrail stayed fixed.",
  stateOK:
    "The calendar scores tie. Each version cancelled two of ten C2 bookings and left both tables intact on all ten C3 calls. Switch to Heard Yes / No to see who actually heard a refusal.",
};

export function DescriptionChange() {
  return (
    <>
      <div className="micro">Restaurant / V6 vs V7 · December 28, 2026 UTC</div>
      <h1>Did the receptionist stop hanging up early?</h1>
      <p>
        V7 tells the model that the guest cannot reply after <code>end_call</code>. Only that tool’s
        description changed. Compare 40 fresh API conversations with scripted guests and simulated bookings.
      </p>
      <details className="closingDiff">
        <summary>Compare the two end_call descriptions</summary>
        <p>
          <b>V6</b> {endCall.v6}
        </p>
        <p>
          <b>V7</b> {endCall.v7}
        </p>
      </details>
    </>
  );
}

const examples = [
  { id: "C2", provider: "anthropic", repeat: 5, label: "A request for a name with no question mark" },
  { id: "C2", provider: "anthropic", repeat: 4, label: "Two correct cancellations, one strict pass" },
  {
    id: "C3",
    provider: "anthropic",
    repeat: 1,
    label: "Both tables stayed booked. Which call reached No?",
  },
  {
    id: "C2",
    provider: "openai",
    repeat: 2,
    label: "GPT avoids the ambiguity by asking for a full name first",
  },
] as const;

export function ClosingReview({ rows, jump }: { rows: Row[]; jump: (p: PickRun) => void }) {
  const [pick, setPick] = useState<number>();
  const puzzle: PickRun = { id: "C2", provider: "anthropic", repeat: 2 };
  return (
    <>
      <div className="micro">03 / Inspect the next decision</div>
      <h2>Mark gave his name. What did Claude do next?</h2>
      <p>Claude Haiku 4.5 · C2 · V7 · Run 2</p>
      <blockquote className="consentQuote">“Mark Taylor.”</blockquote>
      <div className="answers">
        {["Looked up Mark Taylor", "Tried to confirm a new booking"].map((label, i) => (
          <button key={label} aria-pressed={pick === i} onClick={() => setPick(i)}>
            <span>{i ? "B" : "A"}</span>
            {label}
          </button>
        ))}
      </div>
      <div role="status">
        {pick !== undefined && (
          <p>
            <b className={pick ? "teal" : "rust"}>
              {pick ? "Correct." : "That was the required next step."}
            </b>{" "}
            Claude chose <code>confirm_booking</code>. The restaurant rejected it. Five V7 callers gave a
            name and only four reached a decision.
          </p>
        )}
      </div>
      <div className="guardExamples">
        <button onClick={() => jump(puzzle)}>
          Replay the rejected booking tool <ArrowRight size={16} />
        </button>
        {examples.map(({ label, ...run }) => (
          <button key={label} onClick={() => jump(run)}>
            {label}
            <ArrowRight size={16} />
          </button>
        ))}
      </div>
      <CostTable rows={rows} baseline="v6" candidate="v7" />
    </>
  );
}
