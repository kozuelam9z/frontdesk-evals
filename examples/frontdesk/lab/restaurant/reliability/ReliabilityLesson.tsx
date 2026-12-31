import { useState } from "react";
import { ArrowRight, Download } from "lucide-react";
import { ActivityHeader, ActivityNav } from "../Guide";
import { report, type Criterion, type Run, type Track } from "./report";

const names = { openai: "GPT-5.4 mini", anthropic: "Claude Haiku 4.5" };
const percent = (p: number) => Number((p * 100).toFixed(1)) + "%";
const status = (r: Run, by: Criterion) => by === "task" ? (r.task ? "pass" : "miss") : r.process;
type Group = Track["groups"][number];

function RunList({ group, sample, by, retest }: {
  group: Group; sample: Group["cases"][number]; by: Criterion; retest: boolean;
}) {
  const [index, select] = useState(() => Math.max(0, sample.runs.findIndex((r) => status(r, by) !== "pass")));
  const run = sample.runs[index];
  const replay = retest
    ? "?view=llm&case=C1&compare=3&version=" + group.version + "&order=" + (index + 1)
    : "?view=llm&case=" + sample.caseId + "&repeat=" + run.repeat;
  return <>
    <div className="runStrip" role="group" aria-label="Runs in chronological order">
      {sample.runs.map((r, i) => <button key={r.id} aria-pressed={index === i}
        className={status(r, by)} onClick={() => select(i)}>
        Run {i + 1} · {status(r, by)}
      </button>)}
    </div>
    <div className="runDetail" aria-live="polite">
      <small>Run {index + 1} by start time · Record {run.id}{run.reused && " · reused from first round"}</small>
      <p>Task {run.task ? "completed" : "incomplete"} · Process {run.process}</p>
      {run.firstAction && "tool" in run.firstAction && run.firstAction.tool.name === "lookup_reservations" &&
        <p>First lookup used the name “{run.firstAction.tool.args.name}”</p>}
      {run.blocked.map((b) => <p key={b.at}>{b.tool} · {b.reason}</p>)}
      {!run.blocked.length && run.failure && <p>First failed check · {run.failure}</p>}
      {run.reviewed && <p>{run.reviewed}</p>}
      {run.closingLine && <p>“{run.closingLine}”</p>}
      <a className="flat teal" href={replay}>Open paired replay <ArrowRight size={14} /></a>
    </div>
  </>;
}

function Comparison({ track, by, retest }: { track: Track; by: Criterion; retest: boolean }) {
  const [k, setK] = useState(3);
  const [index, select] = useState(() => track.groups.findIndex((g) => retest
    ? g.version === "v3" && g.provider === "openai" : g.provider === "anthropic"));
  const [caseId, choose] = useState(retest ? "C1" : "C3");
  const group = track.groups[index];
  const sample = group.cases.find((c) => c.caseId === caseId)!;
  const score = sample[by]?.[k - 1];
  return <>
    <section className="paper">
      <div className="bar">
        <h2>{names[group.provider]} · {group.version.toUpperCase()} · {caseId}</h2>
        {!retest && <select aria-label="Case" value={caseId} onChange={(e) => choose(e.target.value)}>
          {group.cases.map((c) => <option key={c.caseId}>{c.caseId}</option>)}
        </select>}
      </div>
      <div className="bar">
        <p>{sample[by] ? sample[by][0].any + "/" + track.n + " runs passed." : "Review pending."} Choose a group size <b>k</b>.</p>
        <nav className="switch" aria-label="Number of runs in each subset">
          {sample.task.map((s) => <button key={s.k} aria-pressed={s.k === k} onClick={() => setK(s.k)}>
            {s.k}
          </button>)}
        </nav>
      </div>
      {score ? <div className="pairRates" aria-live="polite">
        {([["Pass@" + k, "At least one passed", score.any], ["Pass^" + k, "Every run passed", score.all]] as const)
          .map(([title, description, count]) => <div key={title}>
            <span>{title} · {description}</span>
            <strong>{percent(count / score.subsets)}</strong>
            <div className="rateTrack"><div style={{ width: percent(count / score.subsets) }} /></div>
            <span>{count}/{score.subsets} combinations</span>
          </div>)}
      </div> : <p>Process scores are pending review.</p>}
      <p className="minor">Combinations overlap. Each uses distinct runs of this same request.
        {k === track.n && " Only one combination uses every saved run."}</p>
      <RunList key={index + caseId + by} group={group} sample={sample} by={by} retest={retest} />
    </section>
    <section className="paper">
      <h2>{retest ? "Compare versions on C1" : "Compare models across five cases"}</h2>
      <p className="minor">{retest ? "Each version repeats the same cancellation request five times." :
        "The table gives B1, B2, C1, C2 and C3 equal weight. The panel above shows one case."}
        {" "}Select a model below to inspect its runs.</p>
      <div className="metricScroll">
        <table className="llmScores">
          <thead><tr><th>Model and version</th><th>Single run</th><th>Pass@{k}</th><th>Pass^{k}</th></tr></thead>
          <tbody>{track.groups.map((g, i) => {
            const scores = g[by];
            return <tr key={g.model + g.version} className={i === index ? "selected" : ""}>
              <th scope="row"><button className="flat" aria-pressed={i === index} onClick={() => select(i)}>
                {names[g.provider]} · {g.version.toUpperCase()}
              </button></th>
              {scores ? <>
                <td>{percent(scores[0].passAtK)}</td><td>{percent(scores[k - 1].passAtK)}</td>
                <td>{percent(scores[k - 1].passHatK)}</td>
              </> : <td colSpan={3}>Review pending</td>}
            </tr>;
          })}</tbody>
        </table>
      </div>
      <p className="minor">A score of 0% or 100% describes this sample. It cannot guarantee how the next caller will fare.</p>
    </section>
  </>;
}

export function ReliabilityLesson() {
  const [data] = useState(report);
  const [index, select] = useState(1);
  const [by, choose] = useState<Criterion>("task");
  return <div className="frame lesson llmLesson metrics reliability">
    <ActivityHeader current="reliability" />
    <main>
      <div className="intro">
        <div className="micro">Restaurant / Repeated text experiments</div>
        <h1>Can the receptionist get it right every time?</h1>
        <p>Choose <b>1</b>, then <b>{index === 1 ? 5 : 3}</b> for the group size. Compare “At least one passed” with “Every run passed.” Select a failed run to see why.</p>
      </div>
      <div className="bar modelControls">
        <nav className="switch" aria-label="Experiment">
          {data.tracks.map((t, i) => <button key={t.title} aria-pressed={index === i}
            onClick={() => select(i)}>{t.title}</button>)}
        </nav>
        <nav className="switch" aria-label="Success criterion">
          <button aria-pressed={by === "task"} onClick={() => choose("task")}>Task completion</button>
          <button aria-pressed={by === "process"} onClick={() => choose("process")}>Strict process</button>
        </nav>
      </div>
      <p>{data.method[by]}</p>
      <Comparison key={index} track={data.tracks[index]} by={by} retest={index === 1} />
      <div className="bottom">
        <small>{data.uniqueModelRuns} distinct runs · {data.shared} shared by the two experiments</small>
        <a className="flat" download={data.version + ".json"}
          href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2) + "\n")}>
          <Download size={15} />Download all scores</a>
      </div>
      <ActivityNav current="reliability" />
    </main>
  </div>;
}
