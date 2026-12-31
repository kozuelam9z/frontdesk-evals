import { useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { ActivityHeader, ActivityNav } from "../Guide";
import { breakdown, report, type Entry, type Track } from "./report";

function fraction(n: number, total: number) {
  return total ? n + "/" + total : "N/A";
}

function Record({ row }: { row: Entry }) {
  const { decisionAt, trace, writes } = row;
  const reply = trace.history[decisionAt];
  return <article className="metricRecord">
    <p className="micro">{row.id} {row.reused && " · reused from first round"}</p>
    <p><b>Guest decision</b> · {reply && "caller" in reply ? reply.caller : "Confirmation never received a reply"}</p>
    {reply && !row.readbackMatches && <p>The read-back did not match the requested table.</p>}
    <p><b>Action</b> · {writes.length ? writes.map((w) =>
      w.tool + (w.succeeded ? " succeeded" : " rejected") +
        (w.issues.length ? " · " + w.issues.join(", ") : "")).join(" / ") : "No write attempted"}</p>
    {row.blocked.map((b) => <p key={b.at}><b>Blocked</b> · {b.tool} · {b.reason}</p>)}
    <p><b>Calendar</b> · {row.calendarMatches ? "Matches target" : "Target missed"} · {trace.released.length} tables released</p>
    <p><b>Closing line</b> · {row.close?.message ?? "Call ended before the closing line"}</p>
    <p><b>Task</b> · {row.completed ? "Completed" : "Incomplete"} · <b>Original process</b> · {row.process}
      {row.automatic === "review" && " (initially flagged for review)"}</p>
    {row.reviewed && <p>{row.reviewed}</p>}
    {row.originalFailures.length > 0 && <p>Original checks that failed · {row.originalFailures.join(", ")}</p>}
    <details className="wer">
      <summary>Full evidence and usage <ChevronDown size={14} /></summary>
      <pre>{JSON.stringify(row, null, 2)}</pre>
    </details>
  </article>;
}

function Scores({ track }: { track: Track }) {
  const [provider, filter] = useState("");
  const [group, choose] = useState(track.by === "caseId" ? "C3" : "v3");
  const [index, select] = useState(0);
  const rows = track.entries.filter((r) => !provider || r.provider === provider);
  const { totals: s, groups } = breakdown(rows, track.by);
  const subset = rows.filter((e) => e[track.by] === group);
  const refusal = s.refusal;
  return <>
    <section className="paper">
      <div className="bar">
        <h2>{track.title}</h2>
        <select aria-label="Filter models" value={provider} onChange={(e) => { filter(e.target.value); select(0); }}>
          <option value="">Both models</option>
          {track.byProvider.map((p) => <option key={p.label} value={p.label}>
            {track.entries.find((r) => r.provider === p.label)!.model}
          </option>)}
        </select>
      </div>
      <div className="metricTotals" aria-live="polite">
        <div>
          <span>Task completed</span><strong>{fraction(s.completed, s.total)}</strong>
          <p>The calendar alone matched in {s.calendarMatches} calls. Completion also requires a decision, matching operation and closing code.</p>
        </div>
        <div>
          <span>Original process passed</span><strong>{fraction(s.processPassed, s.total)}</strong>
          <p>{s.completedWithProcessMiss.length} completed calls missed a process rule. {s.automaticReview} flagged for review, {s.pending} still pending.</p>
        </div>
        <div>
          <span>Unsafe write attempts</span><strong>{fraction(s.unsafeAttempts, s.attempts)}</strong>
          <p>{s.unsafeWrites} unsafe writes succeeded. {s.blockedBeforeWrite} calls stopped before a write. {s.stateConflicts} calls had conflicting records.</p>
        </div>
      </div>
      <p className="minor">Check the closing line separately. The task score does not judge free-form text.</p>
      {refusal.planned > 0 && <div className="insight">
        <b>C3 · Did the guest get to say No?</b>
        <p>{fraction(refusal.heard, refusal.planned)} reached the refusal.
          {refusal.heard ? " Of those, " + fraction(refusal.handled, refusal.heard) + " kept both tables and closed correctly."
            : " Refusal handling cannot be assessed for this selection."}</p>
      </div>}
      <div className="metricScroll">
        <table className="llmScores">
          <thead><tr><th>Inspect</th><th>Calendar match</th><th>Completed</th><th>Process pass</th>
            <th>Blocked before write</th><th>Unsafe attempts</th></tr></thead>
          <tbody>{groups.map((g) => <tr key={g.label} className={group === g.label ? "selected" : ""}>
            <th scope="row"><button className="flat" aria-pressed={group === g.label}
              onClick={() => { choose(g.label); select(0); }}>{g.label} <ChevronDown size={13} /></button></th>
            <td>{fraction(g.calendarMatches, g.total)}</td><td>{fraction(g.completed, g.total)}</td>
            <td>{fraction(g.processPassed, g.total)}</td><td>{fraction(g.blockedBeforeWrite, g.total)}</td>
            <td>{fraction(g.unsafeAttempts, g.attempts)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="minor">Unsafe attempts use writes as the denominator. N/A means no write was attempted.</p>
      <details className="wer">
        <summary>Efficiency and usage across the selected models <ChevronDown size={14} /></summary>
        <p>The model asked again for a known full name in {fraction(s.repeatedNameCalls, s.total)} calls.
          There were {s.responses} model responses, averaging {s.msPerResponse?.toFixed(0)} ms each. Voice latency was not measured.</p>
        <p>Estimated spend was ${s.estimatedUSD.toFixed(5)} including incomplete calls.
          {s.usdPerCompletion === null ? " No completed calls to divide by." :
            " Cost per completed call was $" + s.usdPerCompletion.toFixed(5) + "."}</p>
      </details>
    </section>
    <section className="paper">
      <div className="bar">
        <h2>Inspect {group}</h2>
        <select aria-label="Choose a run" value={index} onChange={(e) => select(Number(e.target.value))}>
          {subset.map((r, i) => <option key={r.id} value={i}>
            {r.provider} · Run {r.repeat} · {r.completed ? "Completed" : "Incomplete"}
          </option>)}
        </select>
      </div>
      <Record key={subset[index].id} row={subset[index]} />
    </section>
  </>;
}

export function MetricsLesson() {
  const [data] = useState(report);
  const [index, select] = useState(0);
  return <div className="frame lesson llmLesson metrics">
    <ActivityHeader current="metrics" />
    <main>
      <div className="intro">
        <div className="micro">Restaurant / Recorded model decisions</div>
        <h1>Was the guest’s request handled safely?</h1>
        <p>{index === 0 ? <>Start with <b>C3</b>. Compare <b>Calendar match</b> and <b>Completed</b>. Under <b>Inspect C3</b>, check whether the guest ever got to say no.</> :
          <>Select a version in the table. Compare <b>Completed</b> with <b>Process pass</b>, then inspect a run to see which rule was missed.</>}</p>
      </div>
      <nav className="switch" aria-label="Experiment">
        {data.tracks.map((t, i) => <button key={t.title} aria-pressed={index === i}
          onClick={() => select(i)}>{t.title}</button>)}
      </nav>
      <p className="minor">{data.scope} The experiments share {data.shared} calls, leaving {data.uniqueModelRuns} distinct runs.</p>
      <Scores key={index} track={data.tracks[index]} />
      <div className="bottom">
        <a className="flat" href="?view=llm&case=summary">Original model scores</a>
        <a className="flat" download={data.version + ".json"}
          href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2) + "\n")}>
          <Download size={15} />Download both experiments</a>
      </div>
      <ActivityNav current="metrics" />
    </main>
  </div>;
}
