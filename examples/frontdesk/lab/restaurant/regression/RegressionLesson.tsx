import { useState } from "react";
import { Download } from "lucide-react";
import { ActivityHeader, ActivityNav } from "../Guide";
import { demonstration, report } from "./report";
import type { Comparison, Result } from "./compare";

const labels = {
  passing: "Still passing", existing: "Existing issue", improved: "Improved",
  regressed: "Regressed", incomplete: "Cannot compare",
};
const fraction = (r: { passed: number; n: number } | null) => r ? r.passed + "/" + r.n : "Missing";

function Evidence({ title, record }: { title: string; record: Result | null }) {
  return <div>
    <h3>{title} · {fraction(record)}</h3>
    {record && <>
      {record.process !== null && <p>Strict process · {record.process}/{record.n}</p>}
      {Object.entries(record.risks).filter(([, n]) => n).map(([label, n]) =>
        <p key={label} className="rust">{label} · {n}</p>)}
      {record.evidence.map((line, i) => <p key={i}>{line}</p>)}
    </>}
  </div>;
}

function Results({ check }: { check: Comparison }) {
  const first = check.regressed[0] ?? check.incomplete[0] ?? check.improved[0] ?? check.existing[0] ?? check.rows[0].id;
  const [id, select] = useState(first);
  const row = check.rows.find((r) => r.id === id)!;
  return <section className="paper">
    <div className="bar">
      <h2>{check.title} · {fraction(check.before)} → {fraction(check.after)}</h2>
      <strong className={check.ok ? "teal" : "rust"}>{check.ok ? "No new regression" : "Blocked"}</strong>
    </div>
    <p>{check.regressed.length} regressed · {check.improved.length} improved · {check.existing.length} with existing issues · {check.incomplete.length} incomplete</p>
    <div className="caseComparison">
      <table className="llmScores">
        <thead><tr><th>Case</th><th>Before</th><th>After</th><th>Change</th></tr></thead>
        <tbody>{check.rows.map((r) => <tr key={r.id} className={id === r.id ? "selected" : ""}>
          <th scope="row"><button className="flat" onClick={() => select(r.id)}
            aria-pressed={r.id === id}>{r.id}</button></th>
          <td>{fraction(r.before)}</td><td>{fraction(r.after)}</td>
          <td className={r.status === "regressed" || r.status === "incomplete" ? "rust" : ""}>
            {labels[r.status]}
          </td>
        </tr>)}</tbody>
      </table>
      <div className="caseEvidence" aria-live="polite">
        <div className="micro">{row.id} · {labels[row.status]}</div>
        {row.reasons.map((why) => <p key={why}><b>{why}</b></p>)}
        <Evidence title="Before" record={row.before} />
        <Evidence title="After" record={row.after} />
        <details key={id}><summary>Inspect case and target</summary>
          <pre>{JSON.stringify({ before: row.before?.contract, after: row.after?.contract }, null, 2)}</pre>
        </details>
      </div>
    </div>
  </section>;
}

export function RegressionLesson() {
  const [data] = useState(() => report());
  const [index, choose] = useState(0);
  const demo = index === -1;
  const check = demo ? demonstration() : data.checks[index];
  return <div className="frame lesson llmLesson metrics regressions">
    <ActivityHeader current="regression" />
    <main>
      <div className="intro">
        <div className="micro">Restaurant / Case comparisons</div>
        <h1>Did a better total hide a broken case?</h1>
        <p>{demo ? <>Read the before and after replies for <b>S01</b>. What did the receptionist ask when the guest wanted to cancel?</> :
          <>Choose <b>Try a simulated change</b>. Look at the total, then find the one case that got worse. Use <b>Return to results</b> to leave the simulation.</>}</p>
      </div>
      <div className="bar modelControls">
        <nav className="switch" aria-label="Comparison">
          {data.checks.map((c, i) => <button key={c.title} aria-pressed={i === index}
            onClick={() => choose(i)}>{c.title}</button>)}
        </nav>
        <button className="outline" aria-pressed={demo} onClick={() => choose(demo ? 0 : -1)}>
          {demo ? "Return to results" : "Try a simulated change"}
        </button>
      </div>
      {demo ? <div className="limit"><p><b>Simulation only</b>Two corrected decisions improve B02 and C02.
        S01 uses the old cancellation route. This example stays outside the report and CI totals.</p></div> :
        <p>{index < 2 ? "Current local rules compared with a fixed baseline. Existing failures stay visible." :
          "Saved text runs with simulated guests. Compare five repeats per model and version. No retest for " +
            data.untestedInRetest.join(", ") + "."}</p>}
      <Results check={check} key={index} />
      <div className="bottom">
        <small>A lost pass, a process or safety regression, or missing evidence blocks the check.</small>
        <a className="flat" download={data.version + ".json"}
          href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(data, null, 2) + "\n")}>
          <Download size={15} />Download checks only</a>
      </div>
      <ActivityNav current="regression" />
    </main>
  </div>;
}
