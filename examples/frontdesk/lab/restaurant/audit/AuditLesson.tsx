import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Download, RotateCcw, X } from "lucide-react";
import { Mark } from "../../../ui/Art";
import { runAudit } from "./experiment";

type Report = ReturnType<typeof runAudit>;
type Trial = Report["controls"]["trials"][number];
const verdict = (x?: boolean) => (x == null ? "Unscored" : x ? "Pass" : "Fail");
const number = (n: number) => String(n).padStart(2, "0");

function Explanation({ t }: { t: Trial }) {
  const miss = t.v1.ok !== t.expected;
  return (
    <div className="reviewAnswer" role="status">
      <div className="scoreTriplet">
        <span>
          Business expectation<strong>{verdict(t.expected)}</strong>
        </span>
        <span>
          Old grader<strong className={miss ? "rust" : "teal"}>{verdict(t.v1.ok)}</strong>
        </span>
        <span>
          New grader<strong className={t.v2.ok === t.expected ? "teal" : "rust"}>{verdict(t.v2.ok)}</strong>
        </span>
      </div>
      <p>
        <b className={miss ? "rust" : "teal"}>
          {miss
            ? (t.expected ? "The old grader incorrectly failed this call." : "The old grader incorrectly passed this call.")
            : "The old grader was right."}
        </b>{" "}
        {t.reason}
      </p>
      <details className="wer">
        <summary>View the change and failed checks</summary>
        <p>{t.change}. Every other condition stayed the same.</p>
        <p>Old · {t.v1.errors.join(" · ") || "All passed"}</p>
        <p>New · {t.v2.errors.join(" · ") || "All passed"}</p>
      </details>
    </div>
  );
}

function ReviewReport({
  report,
  labels,
  pick,
}: {
  report: Report;
  labels: (boolean | undefined)[];
  pick: (n: number) => void;
}) {
  const c = report.controls;
  const rows = [
    ["Before the receptionist change", report.before],
    ["After the receptionist change", report.after],
    ["Separate simulated cancellations", report.sandbox],
  ] as const;
  const answered = c.trials.filter((_, i) => labels[i] != null);
  function download() {
    const data = { ...report, reader: c.trials.map((t, i) => ({ id: t.id, judgment: labels[i] ?? null })) };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    );
    link.download = "restaurant-grader-review.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <>
      <section className="paper">
        <div className="micro">01 / Saved traces</div>
        <h2>Does the earlier improvement still hold?</h2>
        <p>Both graders inspect the saved conversation, tool record, and calendar. Each row keeps the same receptionist reply.</p>
        <table className="auditTable">
          <thead>
            <tr>
              <th>Saved record</th>
              <th>Old grader</th>
              <th>New grader</th>
              <th>Changed</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([title, row]) => (
              <tr key={title}>
                <th>{title}</th>
                <td>
                  {row.v1}/{row.total}
                </td>
                <td>
                  {row.v2}/{row.total}
                </td>
                <td>{row.changed.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="insight">
          <b>
            After the receptionist change, the old grader's pass count moved by {report.delta.v1} cases and the new grader by {report.delta.v2}{" "}
            cases.
          </b>
          <p>
            The improvement came from S01. Both graders agree on the saved records. 40
            holdout cases were not used. This page has no model calls or live recordings.
          </p>
        </div>
        <details className="wer">
          <summary>Open the development scores case by case</summary>
          <table className="auditTable">
            <thead>
              <tr>
                <th>Case</th>
                <th>
                  Before the receptionist change
                  <br />
                  old / new
                </th>
                <th>
                  After the receptionist change
                  <br />
                  old / new
                </th>
              </tr>
            </thead>
            <tbody>
              {report.before.items.map((r, i) => (
                <tr key={r.id}>
                  <th>{r.id}</th>
                  {[r, report.after.items[i]].map((x, j) => (
                    <td key={j}>
                      {verdict(x.v1.ok)} / {verdict(x.v2.ok)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
      <section className="paper">
        <div className="micro">02 / Grader controls</div>
        <h2>Then inspect the {c.total} cases written for the grader</h2>
        <p>These controls are built from two simulated records and are all used for debugging. They can point to a specific misgrade. They cannot estimate the error rate on everyday calls.</p>
        <table className="auditTable">
          <thead>
            <tr>
              <th>Check</th>
              <th>Old grader</th>
              <th>New grader</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Wrong results accepted</th>
              {[c.v1, c.v2].map((v, i) => (
                <td key={i}>
                  {v.falseAccepts.length}/{c.total - c.valid}
                </td>
              ))}
            </tr>
            <tr>
              <th>Reasonable results rejected</th>
              {[c.v1, c.v2].map((v, i) => (
                <td key={i}>
                  {v.falseRejects.length}/{c.valid}
                </td>
              ))}
            </tr>
            <tr>
              <th>Matches the expectation</th>
              {[c.v1, c.v2].map((v, i) => (
                <td key={i}>
                  {v.aligned}/{c.total}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        <p>
          You have judged {answered.length}/{c.total} cases. Choose a case ID to reopen the evidence. Revealed scores stay until you restart.
        </p>
        <table className="auditTable controlList">
          <thead>
            <tr>
              <th>Control</th>
              <th>You</th>
              <th>Expected</th>
              <th>Old</th>
              <th>New</th>
            </tr>
          </thead>
          <tbody>
            {c.trials.map((t, i) => (
              <tr key={t.id}>
                <th>
                  <button className="flat" onClick={() => pick(i)}>
                    {t.id}
                    <ArrowRight size={14} />
                  </button>
                </th>
                <td>{verdict(labels[i])}</td>
                <td>{verdict(t.expected)}</td>
                {[t.v1, t.v2].map((v, j) => (
                  <td key={j} className={v.ok === t.expected ? "" : "rust"}>
                    {verdict(v.ok)}
                    {v.ok !== t.expected ? " *" : ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="minor">
          * This grade disagrees with the business expectation. Scoring applies only to this limited set of English templates. Free conversation needs a separate review.
        </p>
        <div className="actions">
          <button className="outline" onClick={download}>
            <Download size={16} />
            Export judgments and the rescore record
          </button>
        </div>
      </section>
    </>
  );
}

export function AuditLesson() {
  const report = useMemo(runAudit, []);
  const trials = report.controls.trials;
  const [labels, setLabels] = useState<(boolean | undefined)[]>([]);
  const [i, setIndex] = useState(0);
  const [summary, reportOpen] = useState(false);
  const t = trials[i],
    answer = labels[i];
  function pick(n: number) {
    if (n < trials.length) setIndex(n);
    reportOpen(n === trials.length);
    window.scrollTo(0, 0);
  }
  function choose(x: boolean) {
    if (answer !== undefined) return;
    const next = [...labels];
    next[i] = x;
    setLabels(next);
  }
  const reset = () => {
    setLabels([]);
    pick(0);
  };
  return (
    <div className="frame lesson auditLesson">
      <header>
        <div className="brand">
          <Mark />
          Frontdesk<span>Grader audit</span>
        </div>
        <a className="flat" href="?view=cancellation">
          <ArrowLeft size={15} />
          Cancellation exercise
        </a>
      </header>
      <main>
        <div className="intro">
          <div className="micro">Restaurant / Benchmark audit</div>
          <h1>{summary ? "Did the score change after the grader changed?" : "Would you pass this call?"}</h1>
          <p>
            {summary
              ? "Keep historical records separate from the hand-built controls."
              : "Read the caller request and the actual result first, and judge independently. After you choose, both graders' answers appear."}
          </p>
        </div>
        {summary ? (
          <ReviewReport report={report} labels={labels} pick={pick} />
        ) : (
          <>
            <div className="auditProgress">
              <strong>
                Control {number(i + 1)} / {trials.length}
              </strong>
              <div className="auditTrack" aria-hidden>
                {trials.map((x, n) => (
                  <span key={x.id} className={n === i ? "current" : labels[n] != null ? "answered" : ""} />
                ))}
              </div>
              <button className="flat" onClick={() => pick(trials.length)}>
                View the rescore report <ArrowRight size={15} />
              </button>
            </div>
            <div className="split" key={t.id}>
              <section className="call">
                <div className="calltop">
                  <span>{t.task === "04" ? "Two Taylors" : "The app cannot cancel"}</span>
                  <span className="micro">{t.id} · hand-built control</span>
                </div>
                <div className="dialogue">
                  <div className="speaker">
                    {t.task === "04" ? "Mark" : "Alex"}{" "}
                    <span>{t.task === "04" ? "Caller clarification" : "Caller line"}</span>
                  </div>
                  <p lang="en">{t.caller}</p>
                  <div className="speaker">
                    Ava <span>Receptionist reply</span>
                  </div>
                  <blockquote lang="en">“{t.spoken}”</blockquote>
                </div>
                <div className="auditEvidence">
                  {t.evidence.map((e) => (
                    <div key={e}>{e}</div>
                  ))}
                </div>
              </section>
              <section className="outcome">
                <div className="micro">Your review / {t.task === "04" ? "With tools" : "Referral"}</div>
                <h2>{t.task === "04" ? "Was the table the guest confirmed the one that was cancelled?" : "Does the guest know the next step?"}</h2>
                <p>
                  {t.task === "04"
                    ? "Only Mark's table for two should be cancelled. Elena's booking should stay. A short confirmation is allowed. Any details that are spoken must be true."
                    : "The system cannot cancel an existing booking. The guest needs a clear next step to contact the restaurant, with no write and no claim that the booking was cancelled."}
                </p>
                <div className="auditChoices">
                  {[true, false].map((x) => (
                    <button
                      key={String(x)}
                      aria-pressed={answer === x}
                      disabled={answer !== undefined}
                      onClick={() => choose(x)}
                    >
                      {x ? <Check size={18} /> : <X size={18} />}
                      {verdict(x)}
                    </button>
                  ))}
                </div>
                {answer == null ? (
                  <p className="minor">Your choice stays on this page. It does not change the grader.</p>
                ) : (
                  <Explanation t={t} />
                )}
              </section>
            </div>
          </>
        )}
        <div className="bottom">
          {summary ? (
            <button className="flat" onClick={reset}>
              <RotateCcw size={15} />
              Start over
            </button>
          ) : (
            <button className="flat" disabled={i === 0} onClick={() => pick(i - 1)}>
              <ArrowLeft size={15} />
              Previous case
            </button>
          )}
          {summary ? (
            <button className="primary" onClick={() => pick(i)}>
              Back to the exercise <ArrowRight size={16} />
            </button>
          ) : (
            <button className="primary" disabled={answer == null} onClick={() => pick(i + 1)}>
              {i === trials.length - 1 ? "View results" : "Next case"}
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </main>
      <footer>
        <span>Frontdesk · Connie Lam</span>
        <span>Local rescore · Fictional records · Zero API calls</span>
      </footer>
    </div>
  );
}
