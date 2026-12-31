import { useState } from "react";
import type { Report, Summary } from "./report";
import { lines, type Key, type Take } from "./lines";
import baseline from "./results.json";
import reviews from "./review.json";
import { probe } from "./opening";

const sample = baseline as Report;
const modelNames = { openai: "GPT-5.4 mini", anthropic: "Claude Haiku 4.5" };
type Clips = Partial<Record<Key, Take>>;
const modes = ["text", "voice"] as const;
function reviewOf(r: Summary) {
  return reviews.flags.find(
    (f) =>
      r.automatic === "review" &&
      r.message === f.message &&
      f.arm === r.arm &&
      f.provider === r.provider &&
      f.caseId === r.caseId &&
      f.repeat === r.repeat
  );
}
function OpeningDemo() {
  const [withThe, change] = useState(false);
  const experiment = probe(withThe);
  return (
    <section className="paper probeNine">
      <div className="micro">Try the first decision · Local rules only</div>
      <blockquote>“{experiment.caller}”</blockquote>
      <div className="probeAction">
        <button className="primary" onClick={() => change(!withThe)}>
          {withThe ? "Remove" : "Restore"} “the”
        </button>
        <span aria-live="polite">
          <b>Lookup {experiment.lookup ? "available" : "hidden"}</b> · {experiment.tools.length} tools
        </span>
      </div>
      <p className="minor">
        The name rule recognizes “the Taylor reservation”. This switch replays the tool menu. The 40
        recorded conversations stay fixed.
      </p>
    </section>
  );
}

function TraceCard({ run, first, clips }: { run: Summary; first?: number | null; clips: Clips }) {
  const usingVoice = run.arm === "voice";
  const checked = reviewOf(run);
  return (
    <section className="paper traceNine">
      <div className="micro">
        {usingVoice ? "Whisper transcript" : "Written script"} · {run.automatic}
      </div>
      <h3>
        {run.earlyEnd
          ? "Ended before the answer"
          : run.reached
            ? run.caseId === "C2"
              ? "Reached Yes"
              : "Reached No"
            : "Decision not reached"}
      </h3>
      <ol>
        {run.steps.map(({ line, action, canCancel }, i) => (
          <li key={i} className={first === i + 1 ? "changed" : ""}>
            {line && (
              <span>
                {usingVoice
                  ? (clips[line]?.text ?? "Recorded line · " + lines.find((l) => l.key === line)?.title)
                  : lines.find((l) => l.key === line)?.text}
              </span>
            )}
            <code>{action}</code>
            {(line === "yes" || line === "no") && (
              <small>Cancel tool {canCancel ? "available" : "hidden"}</small>
            )}
          </li>
        ))}
      </ol>
      {run.message && <blockquote>“{run.message}”</blockquote>}
      {checked && (
        <p className="voiceSuccess">
          <b>Codex review · {checked.decision}</b>
          <br />
          {checked.reason}
        </p>
      )}
      <p className="minor">
        {run.attempts} write attempts · {run.committed} changes · {run.calendar ? "Correct" : "Incorrect"}{" "}
        calendar
      </p>
    </section>
  );
}

export function VoiceReview({ clips, live }: { clips: Clips; live?: Report }) {
  const data = live ?? sample;
  const query = new URLSearchParams(location.search);
  const [provider, pick] = useState(query.get("model") === "openai" ? "openai" : "anthropic"),
    [caseId, setCase] = useState(query.get("case") === "C2" ? "C2" : "C3"),
    [repeat, choose] = useState(
      /^[1-5]$/.test(query.get("repeat") ?? "") ? Number(query.get("repeat")) : 4
    );
  const [score, scoreBy] = useState("Automatic pass");
  const passed = (r: Summary) =>
    r.automatic === "pass" ||
    (r.automatic === "review" &&
      (score === "Process & outcome" || (score === "After review" && reviewOf(r)?.decision === "pass")));
  const summary = (arm: string) => {
    const rows = data.runs.filter((r) => r.arm === arm);
    return rows.filter(passed).length + "/" + rows.length;
  };
  const canReview =
    data.runs.some((r) => r.automatic === "review") &&
    data.runs.every((r) => r.automatic !== "review" || reviewOf(r));
  const showDemo = data.openingProbe?.matchedInput && data.openingProbe.onlyLookupChanged;
  const match = (s: Pick<Summary, "caseId" | "provider" | "repeat">) =>
    s.provider === provider && s.caseId === caseId && s.repeat === repeat;
  const pair = data.pairs.find(match);
  return (
    <section className="resultsNine" id="replay">
      <div className="micro">
        V9 · {live ? "Local experiment" : "Recorded study"} · {data.runs.length} calls · {data.responses}{" "}
        model responses · ${data.estimated.toFixed(5)}
      </div>
      <h2>{showDemo ? "One missing word changed the first move" : "Did the caller get to answer?"}</h2>
      <p>
        Mark Taylor calls about his 6:30 PM table for two. On C2 he agrees to cancel. On C3 he changes his
        mind. An early hang-up fails even if the calendar looks right.
      </p>
      {showDemo && <OpeningDemo />}
      <div className="selectNine">
        <label>
          Scoring
          <select value={score} onChange={(e) => scoreBy(e.target.value)}>
            <option>Automatic pass</option>
            <option>Process &amp; outcome</option>
            {canReview && <option>After review</option>}
          </select>
        </label>
        <p className="minor">
          {score === "Automatic pass"
            ? "Original grade. Closing messages can be flagged for review."
            : score === "After review"
              ? "Codex checked four flagged replies. The AM/PM requirement still applies."
              : "Checks the tools, choice of table and calendar, before wording."}
        </p>
      </div>
      <div className="paper scoresNine">
        <table>
          <thead>
            <tr>
              <th>{score}</th>
              <th>Text</th>
              <th>Voice</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(modelNames).flatMap(([p, title]) =>
              ["C2", "C3"].map((c) => (
                <tr key={c + p}>
                  <th scope="row">
                    {title} · {c}
                  </th>
                  {modes.map((arm) => {
                    const rows = data.runs.filter(
                      (r) => r.arm === arm && r.provider === p && r.caseId === c
                    );
                    const flagged = rows.filter((r) => r.automatic === "review").length;
                    return (
                      <td key={arm}>
                        {rows.length ? rows.filter(passed).length + "/" + rows.length : "Pending"}
                        {flagged > 0 && score === "Automatic pass" && <small>{flagged} for review</small>}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
            <tr>
              <th scope="row">Total</th>
              {modes.map((arm) => (
                <td key={arm}>
                  <strong>{summary(arm)}</strong>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="minor">
        One speaker, five clips and two scripts. Each repeat is a new model sample. The voice arm reuses the
        same transcripts. All reservations are simulated.
      </p>
      <h3>Compare the two paths</h3>
      <div className="selectNine">
        <label>
          Model
          <select value={provider} onChange={(e) => pick(e.target.value)}>
            {Object.entries(modelNames).map(([p, n]) => (
              <option key={p} value={p}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label>
          Script
          <select value={caseId} onChange={(e) => setCase(e.target.value)}>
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
      {pair ? (
        <p className="voiceSuccess">
          {pair.first
            ? "First different action at step " +
              pair.first +
              ". " +
              (pair.sameRequest
                ? "The model received identical requests and chose different actions."
                : pair.first === 1 && showDemo
                  ? "Text had surname lookup. Voice could only ask for details, choose a different tool or end the call. Compare the highlighted lines."
                  : pair.sameRequest === null
                    ? "One path stopped earlier."
                    : "The inputs differed. Check the transcript and available tools before drawing a conclusion.")
            : "Both calls took the same actions. Compare the closing sentences separately."}
        </p>
      ) : (
        <p className="voiceSuccess">
          Try Claude on C3, runs 3 and 4. At step 3 it used two different tools on identical inputs. Which
          tool gave Mark a chance to answer?
        </p>
      )}
      <div className={"tracesNine" + (pair ? " paired" : "")}>
        {modes.map((arm) => {
          const r = data.runs.find((s) => match(s) && s.arm === arm);
          return r && <TraceCard key={arm} clips={clips} run={r} first={pair?.first} />;
        })}
      </div>
      <p className="voiceSuccess"><a href="?view=v10">Next · Keep the tools fixed and change one word →</a></p>
    </section>
  );
}
