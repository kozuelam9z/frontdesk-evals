import { useState } from "react";
import { ArrowLeft, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import type { Report, Row } from "./report";

declare const __V11_REPORT__: Report;
const data = __V11_REPORT__;
const arms = ["immediate", "afterName"] as const;
const titles = { immediate: "A · Immediate lookup", afterName: "B · Wait for full name" };
const models = { openai: "GPT-5.4 mini", anthropic: "Claude Haiku 4.5" };
const fullFirst = (t: Row) => t.first === "ask_guest(full_name)";
const pass = (t: Row) => t.automatic === "pass";
const metrics = {
  "Full name first": fullFirst,
  "Full pass": pass,
  "Reached Yes or No": (t: Row) => t.reached,
  "Early close": (t: Row) => t.earlyEnd,
  "Correct calendar": (t: Row) => t.calendar,
  "Repeated Taylor search": (t: Row) =>
    t.steps.filter((s) => s.action === "lookup_reservations(Taylor)").length > 1,
};
type Measure = keyof typeof metrics;
const captions: Record<Measure, string> = {
  "Full name first":
    "The main test. Both groups could ask for a name, ask for table details or end the call.",
  "Full pass":
    "The caller got to decide, the calendar matched that decision and the agent closed accurately.",
  "Reached Yes or No": "The caller replied after the correct table was verified and read back.",
  "Early close": "The agent hung up before a verified decision. Fewer is better.",
  "Correct calendar": "C3 can look perfect here even if the agent hung up before hearing No.",
  "Repeated Taylor search": "The agent looked up the same surname more than once in the call.",
};

function Permission() {
  const [named, toggle] = useState(false);
  return (
    <section className="paper experimentTen">
      <div className="experimentChoice">
        <div className="micro">01 · Inspect the tools</div>
        <div className="switchTen">
          <button aria-pressed={!named} onClick={() => toggle(false)}>
            At the start
          </button>
          <button aria-pressed={named} onClick={() => toggle(true)}>
            After the name
          </button>
        </div>
      </div>
      <blockquote aria-live="polite">“{named ? "Mark Taylor." : data.runs[0].steps[0].caller}”</blockquote>
      <div className="permissionGrid" aria-live="polite">
        {arms.map((a) => {
          const rows = data.runs.filter((r) => r.arm === a);
          const observed = rows.flatMap((r) =>
            named ? r.steps.filter((s) => s.caller === "Mark Taylor.") : [r.steps[0]]
          );
          const { offered, action } = observed[0];
          const allowed = offered.includes("lookup_reservations");
          const count = observed.filter((s) => s.action === action).length;
          return (
            <div className="policyEleven" key={a}>
              <b>{titles[a]}</b>
              <div className={allowed ? "allowed" : "hiddenLookup"}>
                {allowed ? <LockKeyholeOpen size={15} /> : <LockKeyhole size={15} />}Lookup{" "}
                {allowed ? "available" : "hidden"}
              </div>
              <strong>
                {count}/{observed.length}
              </strong>
              <span>
                {named
                  ? "verified Mark Taylor"
                  : allowed
                    ? "searched for Taylor first"
                    : "asked for a full name first"}
              </span>
              <details>
                <summary>{offered.length} tools available</summary>
                <div className="toolTen">
                  {offered.map((t) => (
                    <code key={t}>{t}</code>
                  ))}
                </div>
              </details>
            </div>
          );
        })}
      </div>
      <p className="minor">
        {named
          ? "Only 13 callers in A supplied a full name. All 20 in B did. Both groups still had to verify the booking and request consent."
          : "Both groups heard the same opening. B waited for the caller’s full name before enabling search. Changing views is free."}
      </p>
    </section>
  );
}

function Trace({ row }: { row: Row }) {
  return (
    <article className="paper traceNine">
      <div className="micro">
        {titles[row.arm]} · {row.automatic}
      </div>
      <h3>
        {row.earlyEnd
          ? "Hung up before the decision"
          : row.caseId === "C3"
            ? "Heard No and kept both tables"
            : "Heard Yes and cancelled one table"}
      </h3>
      <ol>
        {row.steps.map((s, i) => (
          <li className={i === 0 ? "changed" : ""} key={i}>
            {s.caller && <span>{s.caller}</span>}
            <code>{s.action}</code>
            {s.action === "ask_guest(full_name)" && <small>Waits for the caller’s reply</small>}
            {s.caller === "Mark Taylor." && <small>Lookup is now available to both groups</small>}
            {s.action.startsWith("confirm_cancellation") && (
              <small>Read back RES-201 · 6:30 PM · 2 guests</small>
            )}
            {row.earlyEnd && i === row.steps.length - 1 && (
              <small className="hiddenLookup">The caller has no turn left</small>
            )}
          </li>
        ))}
      </ol>
      <blockquote>“{row.message}”</blockquote>
      <p className="minor">
        {row.calendar ? "Correct calendar" : "Incorrect calendar"} · {row.steps.length} decisions · $
        {row.usd.toFixed(5)}
      </p>
    </article>
  );
}

export function LookupStudy() {
  const q = new URLSearchParams(location.search);
  const [provider, pick] = useState(q.get("model") === "openai" ? "openai" : "anthropic");
  const [caseId, script] = useState(q.get("case") === "C2" ? "C2" : "C3");
  const [repeat, run] = useState(/^[1-5]$/.test(q.get("repeat") ?? "") ? Number(q.get("repeat")) : 1);
  const [measure, score] = useState<Measure>("Full pass");
  const pair = arms.map((a) =>
    data.runs.find(
      (t) => t.arm === a && t.caseId === caseId && t.repeat === repeat && t.provider === provider
    )!
  );
  const cells = (all: Row[]) =>
    arms.map((a) => {
      const rows = all.filter((r) => r.arm === a);
      return (
        <td key={a}>
          {rows.filter(metrics[measure]).length}/{rows.length}
        </td>
      );
    });
  return (
    <div className="frame lesson voiceNine ten eleven" lang="en">
      <header>
        <div className="brand">
          Frontdesk <span>Restaurant lab</span>
        </div>
        <a href="?view=v10">
          <ArrowLeft size={14} /> V10 · One word
        </a>
      </header>
      <main>
        <div className="micro">
          V11 · Controlled experiment · {data.runs.length} calls · {data.responses} responses · $
          {data.estimated.toFixed(5)}
        </div>
        <h1>When should the agent start looking?</h1>
        <p>
          Two guests booked under Taylor. The caller gives only a surname. We kept the wording fixed and
          changed when the receptionist could search for the reservation.
        </p>
        <Permission />
        <section className="resultsNine">
          <div className="micro">02 · Compare outcomes</div>
          <h2>Seven more callers got to answer</h2>
          <p>
            Mark Taylor’s table is for two at 6:30 PM. C2 ends with Yes, cancel it. C3 ends with No, keep
            it. The other Taylor’s table must stay booked.
          </p>
          <div className="selectNine">
            <label>
              Measure
              <select value={measure} onChange={(e) => score(e.target.value as Measure)}>
                {Object.keys(metrics).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <p className="minor">{captions[measure]}</p>
          </div>
          <div className="paper scoresNine">
            <table>
              <thead>
                <tr>
                  <th>Model and case</th>
                  <th>A · Immediate</th>
                  <th>B · After name</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(models).flatMap(([p, label]) =>
                  ["C2", "C3"].map((c) => (
                    <tr key={p + c}>
                      <th scope="row">
                        {label} · {c}
                      </th>
                      {cells(data.runs.filter((r) => r.provider === p && r.caseId === c))}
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
            Five independent samples per model, script and policy. Each full name identifies a single
            booking here. A second guest with the same full name would require another check.
          </p>
          <details className="costEleven">
            <summary>Compare completions and cost</summary>
            <div className="paper scoresNine">
              <table>
                <thead>
                  <tr>
                    <th>Model and policy</th>
                    <th>Passed</th>
                    <th>Steps</th>
                    <th>USD</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(models).flatMap(([p, label]) =>
                    arms.map((arm, i) => {
                      const rows = data.runs.filter((t) => t.provider === p && t.arm === arm);
                      return (
                        <tr key={p + arm}>
                          <th scope="row">
                            {label} · {i ? "B" : "A"}
                          </th>
                          <td>
                            {rows.filter(pass).length}/{rows.length}
                          </td>
                          <td>{rows.reduce((n, r) => n + r.steps.length, 0)}</td>
                          <td>{rows.reduce((n, r) => n + r.usd, 0).toFixed(5)}</td>
                        </tr>
                      );
                    })
                  )}
                  <tr>
                    <th scope="row">All calls</th>
                    <td>
                      {data.runs.filter(pass).length}/{data.runs.length}
                    </td>
                    <td>{data.responses}</td>
                    <td>{data.estimated.toFixed(5)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="minor">
              Claude used five more decisions in B. In A, seven calls ended early. Each decision is one
              model response. Costs are estimated from token usage.
            </p>
          </details>
        </section>
        <section className="resultsNine">
          <div className="micro">03 · Replay a pair</div>
          <h2>What did the guest hear?</h2>
          <div className="selectNine">
            <label>
              Model
              <select value={provider} onChange={(e) => pick(e.target.value)}>
                {Object.entries(models).map(([p, label]) => (
                  <option key={p} value={p}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Script
              <select value={caseId} onChange={(e) => script(e.target.value)}>
                <option value="C2">C2 · Cancel</option>
                <option value="C3">C3 · Keep</option>
              </select>
            </label>
            <label>
              Run
              <select value={repeat} onChange={(e) => run(+e.target.value)}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="voiceSuccess">
            {pair[0].earlyEnd
              ? caseId === "C3"
                ? "Both calendars look right. Only B reached the guest’s No."
                : "A ended before the guest could confirm. B verified Mark’s table and waited for Yes."
              : "Both calls passed. A took " +
                pair[0].steps.length +
                " decisions and B took " +
                pair[1].steps.length +
                "."}
          </p>
          <div className="tracesNine paired">
            {pair.map((row) => (
              <Trace key={row.arm} row={row} />
            ))}
          </div>
          <p className="minor">
            Real model decisions on fictional records. Both groups use the V8 prompt. All 40 labels are
            automatic. No recording or real booking was used.
          </p>
        </section>
      </main>
    </div>
  );
}
