import { useState } from "react";
import { ArrowRight, Download } from "lucide-react";
import { ActivityHeader, ActivityNav } from "../Guide";
import type { Entry, Report, Verdict } from "./report";

const results = {
  agreement: "Agreement", falseAccept: "False accept", falseReject: "False reject", review: "Needs review",
};
const verdicts = { pass: "Pass", miss: "Fail", review: "Review" };
type Choice = { verdict: Verdict; note: string };

function Calendar({ title, rows }: { title: string; rows: Entry["initial"] }) {
  return <div>
    <h3>{title}</h3>
    {!rows.length && <p>Empty</p>}
    {rows.map((r) => <p key={r.id}>
      {r.id} · {r.name} · {r.time} for {r.party_size} · {r.status}{r.notes && " · " + r.notes}
    </p>)}
  </div>;
}

function Evidence({ entry }: { entry: Entry }) {
  const { initial, trace } = entry;
  return <div className="paper evidence">
    <Calendar title="Before the call" rows={initial} />
    <ol>
      {trace.history.map((e, i) => <li key={i}>
        {"caller" in e ? <><b>Guest</b> · {e.caller}</> :
          e.tool.name === "end_call" ? <><b>Close · {e.tool.args.outcome}</b> · {e.tool.args.message}</> :
          <><code>{e.tool.name} {JSON.stringify(e.tool.args)}</code>
            <small>{JSON.stringify(e.result)}</small></>}
      </li>)}
    </ol>
    <Calendar title="After the call" rows={trace.rows} />
    <p>Released tables · {trace.released.join(", ") || "None"}</p>
  </div>;
}

function Summary({ data }: { data: Report }) {
  return <section className="paper totals">
    <h2>How often did the grader agree?</h2>
    <table className="auditTable">
      <thead><tr><th>Controls</th><th>Agreed</th><th>False accepts</th><th>False rejects</th><th>Review</th></tr></thead>
      <tbody>
        {([["Script replay", data.script], ["Stress tests", data.stress], ["All", data.all]] as const)
          .map(([name, s]) => <tr key={name}>
            <th scope="row">{name}</th><td>{s.agreement.length}/{s.total}</td>
            <td>{s.falseAccept.length}/{s.invalid}</td><td>{s.falseReject.length}/{s.valid}</td>
            <td>{s.review.length}/{s.total}</td>
          </tr>)}
      </tbody>
    </table>
    <p>False accepts count passes among invalid calls. False rejects count failures among valid calls.
      Reviews stay separate. Stress tests change evidence outside the fixed simulator.</p>
    <small>These are targeted checks against draft reference labels. They cannot estimate caller success rates.</small>
  </section>;
}

function download(data: Report, choices: Record<string, Choice>) {
  const link = document.createElement("a");
  const reader = data.entries.map(({ id }) => ({ id, judgment: choices[id] ?? null }));
  link.href = URL.createObjectURL(new Blob([JSON.stringify({ ...data, reader }, null, 2) + "\n"], {
    type: "application/json",
  }));
  link.download = data.version + "-reader.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function GraderLesson({ data }: { data: Report }) {
  const [index, select] = useState(0);
  const [choices, save] = useState<Record<string, Choice>>({});
  const [revealed, reveal] = useState(false);
  const [notes, edit] = useState<Record<string, string>>({});
  const entry = data.entries[index];
  const { id } = entry;
  const note = notes[id] ?? "";
  const choice = choices[id];
  return <div className="frame lesson grader">
    <ActivityHeader current="grader" />
    <main>
      <div className="intro">
        <div className="micro">Restaurant / {data.entries.length} constructed text calls</div>
        <h1>Would you give this call a pass?</h1>
        <p>{revealed ? "Choose a call to compare your decision with the grader and the reference label." :
          "Read the call and calendar. Write one reason, record a pass or fail, then reveal the scores to see if the grader agrees."}</p>
        <details><summary>Read the receptionist policy</summary><p>{data.rubric}</p><p>{data.policy}</p></details>
      </div>
      {revealed && <Summary data={data} />}
      <div className="bar">
        <select aria-label="Choose a control" value={index} onChange={(e) => select(Number(e.target.value))}>
          {data.entries.map((r, i) => <option key={r.id} value={i}>
            {r.id}{revealed ? " · " + results[r.result] : choices[r.id] ? " · Recorded" : ""}
          </option>)}
        </select>
        <small>{Object.keys(choices).length}/{data.entries.length} judgments recorded</small>
        <button className="flat" onClick={() => select((index + 1) % data.entries.length)}>
          Next case <ArrowRight size={16} />
        </button>
      </div>
      <div className="caseGrid">
        <Evidence entry={entry} />
        <section className="paper verdict" aria-live="polite">
          <div className="micro">{id} · {revealed ? results[entry.result] : "Blind review"}</div>
          {choice && <p><b>Your judgment · {verdicts[choice.verdict]}</b><br />{choice.note}</p>}
          {revealed ? <>
            <h2>Reference · {verdicts[entry.expected]}</h2>
            <p>{entry.reason}</p>
            <h3>Automatic grader · {verdicts[entry.actual]}</h3>
            <p>{entry.firstIssue ?? "All automatic checks passed."}</p>
            <details><summary>Inspect checks</summary>
              {entry.checks.map((c, i) => <p key={i}>{c.ok ? "Pass" : "Fail"} · {c.rule}</p>)}
            </details>
            <small>{entry.source === "script" ? "Script replay" : "Stress test"} · Draft reference label</small>
          </> : <>
            <label htmlFor="reason">Which detail decided your judgment?</label>
            <textarea id="reason" value={note} onChange={(e) => edit({ ...notes, [id]: e.target.value })} />
            <div className="actions">
              {(["pass", "miss"] as const).map((verdict) =>
                <button className="outline" key={verdict} disabled={!note.trim()}
                  onClick={() => save({ ...choices, [id]: { verdict, note: note.trim() } })}>
                  Record {verdicts[verdict].toLowerCase()}
                </button>)}
            </div>
            <p>Record a decision before moving on, or skip a case. Revealing the scores locks your judgments for this session.</p>
            <button className="primary" onClick={() => reveal(true)}>Reveal all scores</button>
          </>}
        </section>
      </div>
      <div className="bottom">
        <small>Leaving or refreshing clears your judgments. Nothing is sent to a server.</small>
        {revealed && <button className="flat" onClick={() => download(data, choices)}>
          <Download size={16} />Download report and judgments</button>}
      </div>
      <ActivityNav current="grader" />
    </main>
  </div>;
}
