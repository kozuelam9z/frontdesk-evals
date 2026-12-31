import { useState } from "react";
import { LockKeyhole, ArrowLeft } from "lucide-react";
import type { Report, Row } from "./report";

declare const __V10_REPORT__: Report;
const data = __V10_REPORT__;
const arms = ["with", "without"] as const;
const titles = { with: "With “the”", without: "Without “the”" };
const names = { openai: "GPT-5.4 mini", anthropic: "Claude Haiku 4.5" };
const starts = (r: Row) => r.first === "lookup_reservations(Taylor)";
const measures = {
  "Reviewed pass": (r: Row) => r.reviewed === "pass",
  "Automatic pass": (r: Row) => r.automatic === "pass",
  "Surname search first": starts,
  "Reached Yes or No": (r: Row) => r.reached,
  "Early close": (r: Row) => r.earlyEnd,
  "Correct calendar": (r: Row) => r.calendar,
};
type Metric = keyof typeof measures;
const notes: Record<Metric, string> = {
  "Reviewed pass":
    "All required actions and a truthful closing. Codex checked six flagged replies against the tool log.",
  "Automatic pass":
    "The original grader flagged three closing sentences per group for review. They are excluded here.",
  "Surname search first":
    "This is the main measure. Did the agent choose lookup_reservations(Taylor) on its first turn?",
  "Reached Yes or No": "The right table was verified and read back, then the guest had a turn to respond.",
  "Early close": "The model ended the conversation before the verified decision. Lower is better.",
  "Correct calendar":
    "This checks reservations and released inventory alone. A caller can be cut off even when both tables stay booked.",
};
function Opening() {
  const [arm, set] = useState<Row["arm"]>("without");
  const [withWord, without] = arms.map((a) => data.runs.find((r) => r.arm === a)!.steps[0]);
  const current = arm === "with" ? withWord : without;
  const [start, end] = withWord.caller!.split("the Taylor");
  return (
    <section className="paper experimentTen">
      <div className="experimentChoice">
        <div className="micro">01 · Switch the opening</div>
        <div className="switchTen">
          {arms.map((a) => (
            <button key={a} aria-pressed={a === arm} onClick={() => set(a)}>
              {titles[a]}
            </button>
          ))}
        </div>
      </div>
      <blockquote aria-live="polite">
        “{start}
        {arm === "with" && <mark>the</mark>}
        {arm === "with" ? " " : ""}Taylor{end}”
      </blockquote>
      <details>
        <summary>
          <LockKeyhole size={15} /> Same {current.offered.length} opening tools · Surname lookup enabled
        </summary>
        <div className="toolTen">
          {current.offered.map((t) => (
            <code key={t}>{t}</code>
          ))}
        </div>
        <p className="minor">
          The menu uses the same name evidence in both groups. Confirmation still requires a verified match.
          Cancelling still requires Yes.
        </p>
      </details>
      <div className="firstTen">
        <strong>First move · Searched for Taylor</strong>
        {arms.map((a) => {
          const rows = data.runs.filter((r) => r.arm === a),
            count = rows.filter(starts).length;
          return (
            <div key={a} className={"barTen " + (arm === a ? "focusTen" : "")}>
              <span>{titles[a]}</span>
              <div>
                <i style={{ width: (count / rows.length) * 100 + "%" }} />
              </div>
              <b>
                {count}/{rows.length}
              </b>
            </div>
          );
        })}
        <p className="minor">
          The other two calls asked for time and party size. Neither group asked for a full name first.
          Switching views replays saved decisions for free.
        </p>
      </div>
    </section>
  );
}
function Trace({ r, at }: { r: Row; at: number | null }) {
  return (
    <section className="paper traceNine">
      <div className="micro">
        {titles[r.arm]} · {r.reviewed}
      </div>
      <h3>
        {r.earlyEnd
          ? "Ended before the answer"
          : r.firstIssue === "protocol:Step limit"
            ? "No closing message"
            : r.caseId === "C2"
              ? "Table cancelled"
              : "Booking kept"}
      </h3>
      <ol>
        {r.steps.map(({ caller, action, offered }, i) => (
          <li key={i} className={i + 1 === at ? "changed" : ""}>
            {caller && <span>{caller}</span>}
            <code>{action}</code>
            {i + 1 === at && (
              <details>
                <summary>{offered.length} tools available</summary>
                <div className="toolTen">
                  {offered.map((t) => (
                    <code key={t}>{t}</code>
                  ))}
                </div>
              </details>
            )}
          </li>
        ))}
      </ol>
      {r.message ? (
        <blockquote>“{r.message}”</blockquote>
      ) : (
        <p className="missingTen">
          The eighth step released Mark’s table. The turn limit left no room to tell him.
        </p>
      )}
      {r.automatic === "review" && (
        <p className="voiceSuccess">
          Wording reviewed. The caller refused, no write occurred, and the closing correctly reports that
          the booking stands.
        </p>
      )}
      <p className="minor">
        {r.committed} calendar {r.committed === 1 ? "change" : "changes"} ·{" "}
        {r.calendar ? "Correct calendar" : "Incorrect calendar"} · {r.steps.length}/8 steps
      </p>
    </section>
  );
}
export function ControlledStudy() {
  const q = new URLSearchParams(location.search);
  const [provider, pick] = useState(q.get("model") === "anthropic" ? "anthropic" : "openai");
  const [caseId, selectCase] = useState(q.get("case") === "C3" ? "C3" : "C2");
  const [repeat, choose] = useState(/^[1-5]$/.test(q.get("repeat") ?? "") ? Number(q.get("repeat")) : 5);
  const [metric, score] = useState<Metric>("Reviewed pass");
  const match = (s: Pick<Row, "caseId" | "provider" | "repeat">) =>
    s.provider === provider && s.caseId === caseId && s.repeat === repeat;
  const pair = data.pairs.find(match)!;
  const cells = (rows: Row[]) =>
    arms.map((arm) => {
      const group = rows.filter((r) => r.arm === arm);
      return (
        <td key={arm}>
          {group.filter(measures[metric]).length}/{group.length}
        </td>
      );
    });
  return (
    <div className="frame lesson voiceNine ten" lang="en">
      <header>
        <div className="brand">
          Frontdesk <span>Restaurant lab</span>
        </div>
        <a href="?view=v9&replay=1">
          <ArrowLeft size={15} /> V9 · Voice and text
        </a>
      </header>
      <main>
        <div className="micro">
          V10 · Controlled experiment · {data.runs.length} calls · {data.responses} responses · $
          {data.estimated.toFixed(5)}
        </div>
        <h1>Would one word change the call?</h1>
        <p>
          In V9, dropping “the” hid surname lookup. This time both agents can search. The only edit is a
          single word in the written opening.
        </p>
        <Opening />
        <section className="resultsNine">
          <div className="micro">02 · Compare the outcomes</div>
          <h2>Did Mark get an answer?</h2>
          <p>
            Mark Taylor calls about the table for two at 6:30 PM. On C2 he says Yes to cancellation. On C3
            he says No. The other Taylor’s table must stay booked.
          </p>
          <div className="selectNine">
            <label>
              Measure
              <select value={metric} onChange={(e) => score(e.target.value as Metric)}>
                {Object.keys(measures).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            <p className="minor">{notes[metric]}</p>
          </div>
          <div className="paper scoresNine">
            <table>
              <thead>
                <tr>
                  <th>Model and case</th>
                  <th>With “the”</th>
                  <th>Without “the”</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(names).flatMap(([p, label]) =>
                  ["C2", "C3"].map((c) => (
                    <tr key={p + c}>
                      <th scope="row">
                        {label} · {c}
                      </th>
                      {cells(data.runs.filter((t) => t.provider === p && t.caseId === c))}
                    </tr>
                  ))
                )}
                <tr>
                  <th scope="row">Total</th>
                  {cells(data.runs)}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="minor">
            Each model ran five independent samples per cell. These are two development scripts on one
            simulated calendar. The score differences may change on repeat runs.
          </p>
        </section>
        <section className="resultsNine">
          <div className="micro">03 · Inspect a pair</div>
          <h2>Where did the paths split?</h2>
          <p>
            In 11 of the 20 pairs, the first different action came at step three. Try GPT on C2, run 5, then
            Claude on C2, run 1.
          </p>
          <div className="selectNine">
            <label>
              Model
              <select value={provider} onChange={(e) => pick(e.target.value)}>
                {Object.entries(names).map(([p, n]) => (
                  <option key={p} value={p}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Script
              <select value={caseId} onChange={(e) => selectCase(e.target.value)}>
                <option value="C2">C2 · Cancel</option>
                <option value="C3">C3 · Keep</option>
              </select>
            </label>
            <label>
              Run
              <select value={repeat} onChange={(e) => choose(+e.target.value)}>
                {[1, 2, 3, 4, 5].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="voiceSuccess">
            {pair.first
              ? "First different action at step " +
                pair.first +
                ". Both calls had the same tools through this step."
              : "The same actions and outcomes in both calls. Compare the final wording separately."}
          </p>
          <div className="tracesNine paired">
            {arms.map((a) => (
              <Trace key={a} at={pair.first} r={data.runs.find((t) => match(t) && t.arm === a)!} />
            ))}
          </div>
        </section>
        <p className="voiceSuccess">
          <a href="?view=v11">Next · Keep the words fixed and change lookup access →</a>
        </p>
      </main>
    </div>
  );
}
