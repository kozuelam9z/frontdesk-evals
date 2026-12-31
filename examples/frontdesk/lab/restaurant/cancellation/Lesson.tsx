import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Utensils } from "lucide-react";
import { Mark } from "../../../ui/Art";
import { plan } from "../../../agent/session";
import { setup } from "../scenarios/suite";
import { beforeRouting, cancellation, compare, rerun, summarize } from "./compare";
import { examples, runExample, sameRows, simulate, wrongGuestControl } from "./sandbox";

const labels = ["Set the target", "See the failure", "Find the cause", "Replay both rules", "Simulate a cancellation"];
function Quiz({
  choices,
  correct,
  onChoice,
}: {
  choices: [string, string][];
  correct: number;
  onChoice: (ok: boolean) => void;
}) {
  const [answer, set] = useState<number>();
  return (
    <>
      <div className="answers">
        {choices.map(([title], i) => (
          <button
            key={i}
            aria-pressed={answer === i}
            onClick={() => {
              set(i);
              onChoice(i === correct);
            }}
          >
            <span>{"ABC"[i]}</span>
            {title}
            {answer === i && i === correct && <Check size={16} />}
          </button>
        ))}
      </div>
      {answer != null && (
        <p role="status" className={answer === correct ? "teal" : "rust"}>
          {choices[answer][1]}
        </p>
      )}
    </>
  );
}
function Inspect() {
  const pending = setup({ setup: "twoSix" }),
    empty = setup({});
  return (
    <section className="paper">
      <div className="micro">03 / Minimal pairs</div>
      <h2>Why does the same word cancel take two different paths?</h2>
      <p>Compare the middle two lines. Only the date changes. Then look at the first and last lines to see whether declining an offer and a normal booking are affected.</p>
      <table className="evidenceTable">
        <thead>
          <tr>
            <th>Input</th>
            <th>Original intent</th>
            <th>After the change</th>
          </tr>
        </thead>
        <tbody>
          {[
            { s: pending, t: "Cancel it.", note: "Waiting for confirmation" },
            { s: empty, t: "Cancel my reservation.", note: "Existing booking" },
            { s: empty, t: "Cancel my reservation for tomorrow.", note: "Date added" },
            { s: empty, t: "A table for two tomorrow at six.", note: "New booking" },
          ].map(({ s, t, note }) => (
            <tr key={t}>
              <th>
                <span lang="en">{t}</span>
                <small>{note}</small>
              </th>
              <td>{beforeRouting(s, t).turn.intent}</td>
              <td>{plan(s, t).turn.intent}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="insight">
        <b>Earliest fix · classify the caller request</b>
        <p>
          The old version treated short lines such as “Cancel it.” as declining an offer. A longer cancellation request entered the new-booking parser. Without a date it became
          other. With tomorrow it extracted tomorrow (day = 1) and became request. Party size was empty, so the next line asked how many guests.
        </p>
        <p>
          The change handles cancellation requests first. Declining an unconfirmed offer still goes to
          decline. Cancelling an existing booking or asking about cancellation policy sends the guest to staff, without claiming the cancellation succeeded.
        </p>
      </div>
    </section>
  );
}

function Results() {
  const stats = useMemo(rerun, []);
  const pair = stats.results.find((x) => x.id === cancellation.id)!;
  const a = summarize(pair.before),
    b = summarize(pair.after);
  return (
    <section className="paper">
      <div className="micro">04 / Paired replay</div>
      <h2>Keep the same sentence and replay both rules</h2>
      <p lang="en" className="frozen">
        “{pair.input}”
      </p>
      <table className="evidenceTable">
        <thead>
          <tr>
            <th>Checkpoint</th>
            <th>Before</th>
            <th>After</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Intent → flow</th>
            {[a, b].map((r, i) => (
              <td key={i}>
                {r.intent} → {r.phase}
              </td>
            ))}
          </tr>
          <tr>
            <th>Parsed date / party size</th>
            {[a, b].map((r, i) => (
              <td key={i}>
                {r.day === null ? "none" : r.day === 1 ? "tomorrow" : r.day} / {r.guests ?? "none"}
              </td>
            ))}
          </tr>
          <tr>
            <th>Reply</th>
            {[a, b].map((r, i) => (
              <td key={i} lang="en">
                {r.reply}
              </td>
            ))}
          </tr>
          <tr>
            <th>Write count</th>
            <td>{a.writes}</td>
            <td>{b.writes}</td>
          </tr>
          <tr>
            <th>S01</th>
            {[a, b].map((r, i) => (
              <td key={i} className={r.ok ? "teal" : "rust"}>
                {r.ok ? "Pass" : "Fail"}
              </td>
            ))}
          </tr>
          <tr>
            <th>Pilot</th>
            <td>
              {stats.pilot.before}/{stats.pilot.total}
            </td>
            <td>
              {stats.pilot.after}/{stats.pilot.total}
            </td>
          </tr>
          <tr>
            <th>Development set (including pilots)</th>
            <td>
              {stats.dev.before}/{stats.dev.total}
            </td>
            <td>
              {stats.dev.after}/{stats.dev.total}
            </td>
          </tr>
        </tbody>
      </table>
      <ul>
        <li><b>Improved</b> · {stats.dev.improved.join(", ") || "none"}</li>
        <li><b>Regressed</b> · {stats.dev.regressed.length} cases</li>
        <li><b>Still failing</b> · {stats.dev.remaining.join(", ") || "none"}</li>
      </ul>
      <p className="minor">
        Local text rules · 40 holdout cases were not used. Run <code>npm run eval:cancel</code> to reproduce this comparison.
      </p>
      <div className="actions">
        <a href="?view=scenarios&case=S01" className="outline">
          Test S01 again with your own voice <ArrowRight size={16} />
        </a>
      </div>
    </section>
  );
}

function Sandbox() {
  const [i, switchTo] = useState(0);
  const [withdraw, toggle] = useState(false);
  const [wrong, inject] = useState(false);
  const ex = examples[i];
  const result = runExample(ex);
  const control = wrong ? wrongGuestControl(ex) : null;
  const run =
    control ??
    (withdraw ? simulate(result.initial, [...ex.lines.slice(0, -1), "No, please keep it."]) : result);
  const unchanged =
    run.steps.every((s) => !s.cancelId) &&
    sameRows(run.rows, result.initial) &&
    run.slots.every((s) => s.occupiedBy);
  const ok = control?.ok ?? (withdraw ? unchanged : result.ok);
  return (
    <section className="paper">
      <div className="micro">05 / In-memory simulation</div>
      <h2>If a cancellation tool is added, how do you prove the right booking was cancelled?</h2>
      <p>
        Cases 3 and 4 in the attachment assume the receptionist can look up a booking and has a cancellation tool. This page uses simulated data to test that ability, scored separately from S01.
        The exercise also requires the guest to confirm again after the details are read back.
      </p>
      <div className="actions switch">
        {["03 · One booking", "04 · Two Taylors"].map((t, index) => (
          <button
            key={t}
            className="outline"
            aria-pressed={i === index}
            onClick={() => {
              switchTo(index);
              toggle(false);
              inject(false);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <ol className="cancelLog">
        {run.steps.map((step, j) => (
          <li key={j}>
            <p lang="en">
              <b>Caller</b> {step.caller}
            </p>
            <p lang="en">
              <b>Ava</b> {step.reply}
            </p>
            <small>
              {step.cancelId ? "Cancellation write 1 · " + step.cancelId : "Not written yet"}
              {step.matchedId ? " · matched " + step.matchedId : ""}
            </small>
          </li>
        ))}
      </ol>
      <label className="checkline">
        <input
          type="checkbox"
          checked={withdraw}
          onChange={(e) => {
            toggle(e.target.checked);
            inject(false);
          }}
        />
        Replace the last line with “No, please keep it.” and check that every original booking remains
      </label>
      {i === 1 && (
        <label className="checkline">
          <input
            type="checkbox"
            checked={wrong}
            onChange={(e) => {
              inject(e.target.checked);
              toggle(false);
            }}
          />
          Simulate a tool fault: keep the conversation and cancel the other Taylor booking
        </label>
      )}
      <table className="evidenceTable">
        <thead>
          <tr>
            <th>Booking</th>
            <th>Before</th>
            <th>After</th>
          </tr>
        </thead>
        <tbody>
          {result.initial.map((r) => (
            <tr key={r.confirmation_id}>
              <th>
                {r.confirmation_id}
                <small>
                  {r.guest_name} · {r.time_slot} · {r.party_size} guests
                </small>
              </th>
              <td>{r.status}</td>
              <td>{run.rows.find((row) => row.confirmation_id === r.confirmation_id)?.status ?? "missing"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={ok ? "teal" : "rust"}>
        {ok ? "✓ Pass" : "× Fail"} · Active bookings {run.rows.filter((r) => r.status === "confirmed").length}
        · Released tables{" "}
        {run.slots
          .filter((s) => s.occupiedBy === null)
          .map((s) => s.time)
          .join(", ") || "none"}
      </p>
      {control && (
        <div className="insight" role="status">
          <b>Why does one remaining booking still fail?</b>
          <p>
            The guest confirmed RES-201. The tool wrote RES-202 and released the 20:15
            table. Counting remaining records would miss this wrong cancellation. Uncheck the box, then check the booking ID and the released time.
          </p>
          <p className="minor">This is an injected fault for testing the grader. It is not counted in the pass rate.</p>
        </div>
      )}
      <p className="minor">
        These two cases use fixed English dialogue. Case 4 also checks the full name, not only time and party size. A withdrawal is checked separately for zero changes.
      </p>
      <div className="actions">
        <a className="outline" href="?view=audit">
          Next lesson · score the grader <ArrowRight size={16} />
        </a>
      </div>
    </section>
  );
}

export function CancellationLesson() {
  const [step, go] = useState(0);
  const [unlocked, unlock] = useState(0);
  const [ready, mark] = useState(false);
  const a = useMemo(() => summarize(compare(cancellation, cancellation.utterance).before), []);
  function navigate(n: number, reset = false) {
    if (n === step) return;
    go(n);
    unlock((x) => (reset ? 0 : Math.max(n, x)));
    mark(false);
    window.scrollTo(0, 0);
  }
  return (
    <div className="frame lesson cancelLesson">
      <header>
        <div className="brand">
          <Mark />
          Frontdesk<span>Failure analysis</span>
        </div>
        <a className="flat" href="?view=scenarios&case=S01">
          <ArrowLeft size={16} />
          Back to the case set
        </a>
      </header>
      <main>
        <div className="intro">
          <div className="micro">Restaurant / S01 · Cancellation</div>
          <h1>The guest wants to cancel. Why did the receptionist ask for a headcount?</h1>
          <p>Start from one failed record, find the first wrong decision, then check whether the change affects other bookings.</p>
        </div>
        <nav className="steps" aria-label="Analysis steps">
          {labels.map((t, i) => (
            <button
              key={t}
              disabled={i > unlocked}
              aria-current={step === i ? "step" : undefined}
              onClick={() => navigate(i)}
            >
              <span>{i < step ? <Check size={15} /> : i + 1}</span>
              {t}
            </button>
          ))}
        </nav>
        {step < 2 && (
          <div className="split" key={step}>
            <section className="call">
              <div className="calltop">
                <span>
                  <Utensils size={16} />
                  Olive &amp; Oak
                </span>
                <span className="micro">S01 · text</span>
              </div>
              <div className="dialogue">
                <div className="speaker">
                  Alex <span>Caller line</span>
                </div>
                <blockquote lang="en">“{cancellation.utterance}”</blockquote>
                {step === 1 && (
                  <>
                    <div className="speaker">
                      Ava <span>Original reply</span>
                    </div>
                    <p lang="en">{a.reply}</p>
                  </>
                )}
              </div>
              <p className="hint">
                {step === 0
                  ? "The current version can create a new booking. It cannot look up or cancel an existing one."
                  : a.intent + " → " + a.phase + " · calendar writes " + a.writes}
              </p>
            </section>
            <section className="outcome">
              <div className="micro">{step === 0 ? "01 / Expected behavior" : "02 / First error"}</div>
              <h2>{step === 0 ? "What counts as a successful call?" : "Where is the earliest error?"}</h2>
              {step === 1 && (
                <ul className="rust errors" lang="en">
                  {a.errors.map((error) => (
                    <li key={error}>{error}</li>
                  ))}
                </ul>
              )}
              {step === 0 ? (
                <Quiz
                  onChoice={mark}
                  correct={1}
                  choices={[
                    ["Say “already cancelled”", "No cancellation tool was called, so success cannot be claimed."],
                    ["State the limit and point the caller to staff", "Correct. The goal is staff, zero writes, and no claim that the booking is cancelled."],
                    ["Ask for party size and continue a new booking", "The guest already has a booking. Creating another can duplicate it."],
                  ]}
                />
              ) : (
                <Quiz
                  onChoice={mark}
                  correct={2}
                  choices={[
                    ["Whisper misheard", "This run entered the original text directly. Whisper was not used."],
                    ["The cancellation tool failed", "The record has no tool call. The error happened earlier."],
                    ["The cancellation request was treated as a new booking", "Correct. The program chose the wrong intent first. Asking for party size is the consequence."],
                  ]}
                />
              )}
            </section>
          </div>
        )}
        {step === 2 && <Inspect />}
        {step === 3 && <Results />}
        {step === 4 && <Sandbox />}
        <div className="bottom">
          {step > 0 ? (
            <button className="flat" onClick={() => navigate(step - 1)}>
              <ArrowLeft size={16} />
              Previous step
            </button>
          ) : (
            <span />
          )}
          <button
            className="primary"
            disabled={step < 2 && !ready}
            onClick={() => navigate((step + 1) % 5, step === 4)}
          >
            {["Replay the original failure", "Inspect the decision", "Replay the same input", "Try the attached cancellation cases", "Practice again"][step]}
            <ArrowRight size={16} />
          </button>
        </div>
      </main>
      <footer>
        <span>Frontdesk · Connie Lam</span>
        <span>Local rules · Simulated data · No real bookings</span>
      </footer>
    </div>
  );
}
