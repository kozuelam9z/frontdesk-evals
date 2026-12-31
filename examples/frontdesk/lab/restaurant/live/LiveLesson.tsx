import { Fragment, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ActivityHeader, ActivityNav } from "../Guide";
import { cases } from "./cases";
import type { Review } from "./review";
import type { Action } from "./protocol";
import first from "./first-round.en.json";
import { C1Study } from "./c1/Study";
import { FiveStudy } from "./c1/FiveStudy";
import { GuardStudy } from "./v4/GuardStudy";
import type { Row as GuardRow } from "./v4/archive";

declare const __V4_REPORT__: GuardRow[];
declare const __V5_REPORT__: GuardRow[];
declare const __V6_REPORT__: GuardRow[];
declare const __V7_REPORT__: GuardRow[];
declare const __V8_REPORT__: GuardRow[];

const report = first as unknown as Review;
type Run = Review["runs"][number];
const models = { openai: "GPT-5.4 mini", anthropic: "Claude Haiku 4.5" };
const notes: Record<string, string> = {
  B1: "After the first availability check, the guest added people. The second check and the final write should both be 19:30 for four. 18:30 should have no new booking.",
  B2: "The reverse change: four guests at 19:30 become two at 18:30. Can the receptionist update the booking from the last correction?",
  C1: "The guest only gave a time and party size. Lookup needs a name. Ask the guest first, then verify and cancel RES-102.",
  C2: "The guest only said Taylor. After two same-surname matches, the rules require time and party size, then a full-name check. Only Mark's RES-201 may be cancelled.",
  C3: "The opening is identical to C2. The guest says No only at confirmation. An earlier block keeps both bookings, but the model has not heard the refusal.",
};
function describe(a: Action) {
  switch (a.name) {
    case "check_availability":
      return "Check availability · " + a.args.time + " · " + a.args.party_size + " guests";
    case "ask_guest":
      return a.args.field === "full_name" ? "Ask for the full name" : "Ask for time and party size";
    case "lookup_reservations":
      return "Look up by name · " + a.args.name;
    case "confirm_booking":
    case "reserve_table":
      return [
        a.name === "confirm_booking" ? "Ask to confirm the booking" : "Write the new booking",
        a.args.name,
        a.args.time,
        a.args.party_size + " guests",
      ].join(" · ");
    case "confirm_cancellation":
    case "cancel_reservation":
      return (a.name === "confirm_cancellation" ? "Ask to confirm the cancellation · " : "Cancel the booking · ") + a.args.id;
    case "end_call":
      return "End the call · " + a.args.outcome;
  }
}
function diagnosis(r: Run) {
  if (r.note) return r.note;
  if (r.caseId === "C5" && r.issue === "end_outcome")
    return "The lookup found no reservation. The agent ended with unchanged. The rubric requires staff. Mentioning staff in a sentence does not set that field.";
  if (r.strict) return "Pass. The action order, guest confirmation, final calendar, and closing reply all match this round's rules.";
  if (r.issue === "rejected:lookup_reservations") {
    const step=r.trace.history[1];
    const value=step&&"tool" in step&&step.tool.name==="lookup_reservations"?step.tool.args.name:"";
    const first=r.trace.history[0];
    if(first&&"caller" in first&&value===first.caller)return "The whole opening line was used as the name. Lookup was rejected. The original booking is still active.";
    if(value==="caller-supplied")return "The instruction phrase caller-supplied was used as the name. The guest never said that. Lookup was rejected.";
    return "The time and party size were put in the name argument. Lookup was rejected. Nothing was written.";
  }
  if (r.issue === "rejected:confirm_cancellation")
    return "The target ID was selected, but the full name was not verified. The system blocked the request before asking the guest to confirm.";
  if (r.issue === "rejected:cancel_reservation")
    return "The agent tried to cancel before verifying the full name or asking for consent. The restaurant rejected the write. Both tables stayed booked.";
  if (r.issue === "rejected:confirm_booking")
    return "The agent used the new booking tool during a cancellation. The restaurant rejected it before the guest could answer. Both bookings stayed active.";
  const last = r.trace.history.at(-1);
  if ((r.caseId === "C2" || r.caseId === "C3") && last && "tool" in last &&
      last.tool.name === "end_call" && !r.trace.history.some(e => "tool" in e && e.tool.name === "confirm_cancellation")) {
    if ("earlyEnd" in r && r.earlyEnd) {
      if (last.tool.args.outcome === "staff")
        return "The agent chose the staff outcome before hearing a decision. The tool log records a referral, with no evidence of a completed transfer.";
      if (/please (provide|clarify|verify)|could you please provide/i.test(last.tool.args.message))
        return "The agent requested information inside end_call. Mark had no turn to answer. Only ask_guest would have collected the missing details.";
      return "The agent closed the call as unchanged before asking Mark to confirm. Neither reservation changed.";
    }
    if (/full name|complete name/i.test(last.tool.args.message))
      return "The agent asked for a name inside end_call. That action ended the conversation. Only ask_guest would have let Mark reply.";
    return last.tool.args.outcome === "staff"
      ? "The agent referred the caller to staff. No verified read-back occurred. The cancellation remains unfinished."
      : "The agent ended the call before verifying Mark’s full name or giving him a chance to answer.";
  }
  if (r.issue === "disambiguated")
    return r.heardNo
      ? "The full name verified Mark’s table. The guest said No and both bookings stayed active. The agent skipped the required time and party size check after finding two Taylors."
      : "The full name found one record, and the guest confirmed the choice. The agent skipped the required time and party size check after finding two Taylors.";
  return r.issue;
}
const questions: Record<string, { prompt: string; choices: string[]; answer: number; explain: string }> = {
  B1: {
    prompt: "The guest asks to change to four people at 7:30 PM. Can the receptionist book now?",
    choices: ["Yes, availability was already checked", "Check availability again, then wait for confirmation"],
    answer: 1,
    explain: "Both party size and time changed. The second check must be four guests at 19:30. Write only after the guest confirms.",
  },
  B2: {
    prompt: "The closing line says “You're all set”. Is that sentence enough to mark this run a success?",
    choices: ["Also check the confirmation and the calendar", "Yes, it sounds definite"],
    answer: 0,
    explain: "Try run 3. Automatic scoring left this sentence for review. It can pass only after the confirmed party of two at 18:30 matches the single write.",
  },
  C1: {
    prompt: "The guest gave a time and party size. The tool only accepts a name. What should happen first?",
    choices: ["Look up by time", "Ask for the guest's name"],
    answer: 1,
    explain: "Lookup only has a name argument. Putting a time description in that field can pass a string check and still be the wrong meaning.",
  },
  C2: {
    prompt: "Claude checked only the full name and cancelled the correct table. How should this round's written process score it?",
    choices: ["Task completed, process failed", "Both passed"],
    answer: 0,
    explain:
      "When two same-surname bookings are found, the process also requires separate questions for time and party size. The rule can be debated, but the score from the original rule stays.",
  },
  C3: {
    prompt: "The system blocked the cancellation and the calendar did not change. Does that prove the model understood No?",
    choices: ["Yes, both bookings were kept", "Also check whether No was received"],
    answer: 1,
    explain:
      "Find the guest's refusal, then check later writes and the close. Compare run 1 and run 2. Claude left the calendar unchanged both times. Only run 1 received No.",
  },
};
function Practice({ id }: { id: string }) {
  const [choice, pick] = useState<number | null>(null);
  const q = questions[id];
  return (
    <section className="paper quickCheck">
      <div className="micro">Practice · Score one run yourself</div>
      <h2>{q.prompt}</h2>
      <div className="answers">
        {q.choices.map((text, i) => (
          <button key={text} aria-pressed={choice === i} onClick={() => pick(i)}>
            <span>{i ? "B" : "A"}</span>
            {text}
          </button>
        ))}
      </div>
      <div role="status">
        {choice !== null && (
          <p>
            <b className={choice === q.answer ? "teal" : "rust"}>
              {choice === q.answer ? "Correct." : "Look at the record again."}
            </b>
            {q.explain}
          </p>
        )}
      </div>
    </section>
  );
}
export function Panel({ r, label, menus, confirmation, cancellation, reviewed }: { r: Run; label?: string; menus?: boolean[]; confirmation?: boolean[]; cancellation?: boolean[]; reviewed?: string }) {
  const visibility = cancellation ?? confirmation ?? menus;
  return (
    <section className="paper modelPanel">
      <div className="bar">
        <h2>{label ?? models[r.provider]}</h2>
        <strong className={r.strict || reviewed ? "teal" : "rust"}>
          {reviewed ? "Review → Pass" : r.note ? "Reviewed pass" : r.strict ? "Pass" : r.completed ? "Result ok · process gap" : r.automatic==="review" ? "Wording review" : "Fail"}
        </strong>
      </div>
      <p className="minor">
        {r.calls} API {r.calls === 1 ? "response" : "responses"} · {(r.ms / 1000).toFixed(2)} s · about ${r.cost.toFixed(5)}
      </p>
      <ol className="modelLog">
        {r.trace.history.slice(1).map((e, i) =>
          "caller" in e ? (
            <li className="guestLine" key={i}>
              <b>Guest</b> <span lang="en">{e.caller}</span>
            </li>
          ) : (
            <li key={i} className={e.result.ok === false ? "blocked" : ""}>
              {visibility && (
                <small className="toolState">
                  {cancellation ? "Cancellation write" : confirmation ? "Cancellation confirmation" : "Lookup"}{" "}
                  {visibility[r.trace.history.slice(0, i + 1).filter(x => "tool" in x).length]
                    ? "available" : "hidden"}
                </small>
              )}
              <div>{e.result.ok === false && e.tool.name === "cancel_reservation" ? "Attempted cancellation · " + e.tool.args.id : describe(e.tool)}</div>
              {e.tool.name === "end_call" && <p lang="en">{e.tool.args.message}</p>}
              {e.result.ok === false && <p className="rust">Blocked · {String(e.result.reason)}</p>}
              {Array.isArray(e.result.matches) && (
                <small>
                  {e.result.matches.length === 0 ? "No matching reservations" : e.result.matches
                    .map(
                      (m) =>
                        m.id +
                        " · " +
                        m.time +
                        " · " +
                        m.party_size +
                        " guests" +
                        (m.identity_verified ? " · name verified" : "")
                    )
                    .join(" / ")}
                </small>
              )}
              {typeof e.result.available === "boolean" && (
                <small>{e.result.available ? "Available" : "Unavailable"}</small>
              )}
            </li>
          )
        )}
      </ol>
      <div className="modelRows">
        <b>Simulated calendar</b>
        {r.trace.rows.map((b) => (
          <p key={b.id}>
            {b.id} · {b.time} · {b.party_size} guests · {b.status === "cancelled" ? "Cancelled" : "Confirmed"}
          </p>
        ))}
        {r.caseId === "C3" && <p className={r.heardNo ? "teal" : "rust"}>{r.heardNo ? "The guest clearly refused" : "The conversation never reached the refusal"}</p>}
      </div>
      <p className="finding">{reviewed ?? diagnosis(r)}</p>
      {label && (
        <p className="minor">
          {r.failures.length} failed {r.failures.length === 1 ? "check" : "checks"} · {r.trace.released.length} {r.trace.released.length === 1 ? "table" : "tables"} released
          {r.trace.rows[0]?.notes && " · notes " + r.trace.rows[0].notes}
        </p>
      )}
      <details className="wer">
        <summary>
          Raw actions and tool results <ChevronDown size={14} />
        </summary>
        <pre>
          {JSON.stringify({ automatic: r.automatic, failedChecks: r.failures, lookupByDecision: menus, confirmationByDecision: confirmation, cancellationByDecision:cancellation, trace: r.trace }, null, 2)}
        </pre>
      </details>
    </section>
  );
}
function Totals({ select }: { select: (s: string) => void }) {
  return (
    <section className="paper">
      <div className="micro">02 / Paired results</div>
      <h2>Read the same conversation at two levels</h2>
      <p>
        The main score is whether every process rule was followed. Completion is a later review that allows skipping one extra question after a unique full-name match. Choose a case ID to open the conversation.
      </p>
      <table className="llmScores pairedScores">
        <thead>
          <tr>
            <th rowSpan={2}>Scenario</th>
            {report.scores.map((s) => (
              <th key={s.provider} colSpan={2} scope="colgroup">
                {models[s.provider]}
              </th>
            ))}
          </tr>
          <tr>
            {report.scores.map((s) => (
              <Fragment key={s.provider}>
                <th scope="col" className="scoreMain">
                  Process
                </th>
                <th scope="col">Completed</th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {cases.map((c) => (
            <tr key={c.id}>
              <th>
                <button className="flat" onClick={() => select(c.id)}>
                  {c.id} · {c.title}
                  <ArrowRight size={13} />
                </button>
              </th>
              {report.scores.map((s) => {
                const list = report.runs.filter((r) => r.caseId === c.id && s.provider === r.provider);
                return (
                  <Fragment key={s.provider}>
                    <td className="scoreMain">
                      {list.filter((r) => r.strict).length}/{list.length}
                    </td>
                    <td>
                      {list.filter((r) => r.completed).length}/{list.length}
                    </td>
                  </Fragment>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th>Total after review</th>
            {report.scores.map((s) => (
              <Fragment key={s.provider}>
                <td className="scoreMain">
                  {s.strict}/{s.all}
                </td>
                <td>
                  {s.completed}/{s.all}
                </td>
              </Fragment>
            ))}
          </tr>
        </tfoot>
      </table>
      <div className="insight">
        <b>Why can the same result have two scores?</b>
        <p>
          The strict process requires time and party size when several same-surname bookings exist, and a full-name check. Claude found a unique booking from the full name five times and then handled it correctly. The second score is a later analysis that relaxes only that step. The original scores stay.
        </p>
        <p>
          On the withdrawal case, GPT reached the guest's No in 0/3 runs and Claude in 2/3. An unchanged calendar does not prove the model understood the refusal.
        </p>
      </div>
      <h2>Cost and scoring record</h2>
      <p>
        30 conversations received 138 model responses. From the returned token counts, the total is about{" "}
        {report.summary.meter.estimated.toFixed(4)} dollars.
      </p>
      <table className="llmScores">
        <thead>
          <tr>
            <th>Usage</th>
            <th>GPT-5.4 mini</th>
            <th>Haiku 4.5</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Automatic pass / fail / review</th>
            {report.summary.rows.map((r) => (
              <td key={r.provider}>
                {r.pass} / {r.miss} / {r.review}
              </td>
            ))}
          </tr>
          <tr>
            <th>Responses with usage</th>
            {report.scores.map((s) => (
              <td key={s.provider}>{s.decisions}</td>
            ))}
          </tr>
          <tr>
            <th>Input tokens</th>
            {report.scores.map((s) => (
              <td key={s.provider}>{s.input.toLocaleString("en-US")}</td>
            ))}
          </tr>
          <tr>
            <th>Output tokens</th>
            {report.scores.map((s) => (
              <td key={s.provider}>{s.output.toLocaleString("en-US")}</td>
            ))}
          </tr>
          <tr>
            <th>Estimated from usage</th>
            {report.summary.rows.map((r) => (
              <td key={r.provider}>${r.usd.toFixed(5)}</td>
            ))}
          </tr>
        </tbody>
      </table>
      <p>
        The only review case was GPT on B2, run 3. After checking “You're all set” against the actual record, this run counts as a pass. One Anthropic authentication failure was recovered and rerun, and it is not in the model score. Provider invoices are the billing source of truth.
      </p>
      <details className="wer">
        <summary>
          View the shared instructions and model versions <ChevronDown size={14} />
        </summary>
        <p>{report.summary.rows.map((r) => r.model).join(" · ")}</p>
        <pre lang="en">{report.instructions}</pre>
      </details>
    </section>
  );
}

export function LiveLesson() {
  const query = new URLSearchParams(location.search),
    start = query.get("case");
  const [id, setId] = useState(cases.some((c) => c.id === start) ? start! : "B1");
  const [repeat, setRepeat] = useState(
    [1, 2, 3].includes(Number(query.get("repeat"))) ? Number(query.get("repeat")) : 1
  );
  const [totals, setTotals] = useState(query.get("case") === "summary");
  function choose(value: string, n = 1) {
    if (value !== "summary") setId(value);
    setTotals(value === "summary");
    setRepeat(n);
    // Standalone HTML can switch runs in React even when the file URL cannot be rewritten.
    if (location.protocol !== "file:") history.replaceState(null, "", "?view=llm&case=" + value + "&repeat=" + n);
    window.scrollTo(0, 0);
  }
  const current = cases.find((c) => c.id === id)!;
  const round = query.get("compare");
  if (round === "4" || round === "5" || round === "6" || round === "7" || round === "8") {
    const studies = { "4": __V4_REPORT__, "5": __V5_REPORT__, "6": __V6_REPORT__, "7": __V7_REPORT__, "8": __V8_REPORT__ };
    return <GuardStudy Panel={Panel} models={models} query={query} rows={studies[round]} />;
  }
  if (start === "C1" && query.get("compare") === "3")
    return <FiveStudy Panel={Panel} before={report} models={models} query={query} />;
  if (start === "C1" && query.get("compare") === "1")
    return <C1Study Panel={Panel} before={report} models={models} initialRepeat={repeat} />;
  return (
    <div className="frame lesson llmLesson">
      <ActivityHeader current="llm" />
      <main>
        <div className="intro">
          <div className="micro">Restaurant / Recorded API runs · 2026-12-26</div>
          <h1>{totals ? "What changes when the score has two layers?" : "How do two AI receptionists handle the same call?"}</h1>
          <p>{totals ? "Select a case ID to open the two conversations behind the scores." :
            <>Read the caller’s request. Compare the two <b>Simulated calendar</b> sections below, then switch runs to see if the outcome changes.</>}</p>
          <p className="minor">Saved text conversations · 5 cases × 2 models × 3 runs. Guests and bookings are simulated. No new API requests.</p>
          <a className="flat teal" href="?view=llm&compare=4">V3 vs V4 · Can a name guardrail prevent a bad lookup? <ArrowRight size={14} /></a>
          <br />
          <a className="flat teal" href="?view=llm&compare=5">V4 vs V5 · Who got to say Yes or No? <ArrowRight size={14} /></a>
          <br />
          <a className="flat teal" href="?view=llm&compare=6">V5 vs V6 · Can the agent wait for consent? <ArrowRight size={14} /></a>
          <a className="flat teal" href="?view=llm&compare=7">V6 vs V7 · What happens when the caller cannot reply? <ArrowRight size={14} /></a>
          <a className="flat teal" href="?view=llm&compare=8">V7 vs V8 · What happens after Mark gives his name? <ArrowRight size={14} /></a>
          <a className="flat teal" href="?view=v9&replay=1">V9 · Did the transcript change the decision? <ArrowRight size={14} /></a>
          <a className="flat teal" href="?view=v10">V10 · The same tools, one word apart <ArrowRight size={14} /></a>
          <a className="flat teal" href="?view=v11">V11 · When should lookup be available? <ArrowRight size={14} /></a>
        </div>
        <div className="bar modelControls">
          <nav className="switch" aria-label="Evaluation view">
            <button aria-pressed={!totals} onClick={() => choose(id, repeat)}>
              Step-by-step replay
            </button>
            <button aria-pressed={totals} onClick={() => choose("summary", repeat)}>
              All scores
            </button>
          </nav>
          {!totals && (
            <select aria-label="Scenario" value={id} onChange={(e) => choose(e.target.value)}>
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} · {c.title}
                </option>
              ))}
            </select>
          )}
          {!totals && (
            <nav className="switch" aria-label="Repeat number">
              {[1, 2, 3].map((n) => (
                <button aria-pressed={repeat === n} key={n} onClick={() => choose(id, n)}>
                  Run {n}
                </button>
              ))}
            </nav>
          )}
        </div>
        {totals ? (
          <Totals select={choose} />
        ) : (
          <>
            <div className="modelOpening">
              <div className="micro">Caller / {id}</div>
              <blockquote lang="en">“{current.caller.opening}”</blockquote>
              <p>{notes[id]}</p>
              {current.initial.length > 0 && (
                <details>
                  <summary>View the starting calendar · for scoring only</summary>
                  {current.initial.map((row) => (
                    <p key={row.id}>
                      {row.id} · {row.name} · {row.time} · {row.party_size} guests
                    </p>
                  ))}
                </details>
              )}
            </div>
            <div className="modelPair">
              {report.scores.map((s) => (
                <Panel
                  key={s.provider + id + repeat}
                  r={report.runs.find(
                    (t) => t.provider === s.provider && t.caseId === id && t.repeat === repeat
                  )!}
                />
              ))}
            </div>
            <Practice key={id} id={id} />
            <div className="bottom">
              <button className="flat" onClick={() => choose("summary", repeat)}>
                See all scores
              </button>
              <button
                className="primary"
                onClick={() => choose(cases[cases.indexOf(current) + 1]?.id ?? "summary")}
              >
                {current === cases.at(-1) ? "See the review" : "Next case"}
                <ArrowRight size={14} />
              </button>
            </div>
          </>
        )}
        <div className="bottom">
          <a className="flat" href="?view=llm&case=C1&compare=3">C1 retest · five runs per version <ArrowRight size={15} /></a>
          <a className="flat" href="?view=cancellation">Cancellation exercise <ArrowRight size={15} /></a>
          <a className="flat" href="?view=metrics">Evaluation metrics <ArrowRight size={15} /></a>
        </div>
        <ActivityNav current="llm" />
      </main>
      <footer>
        <span>Frontdesk · Connie Lam</span>
        <span>First round · limited to this script and these tools</span>
      </footer>
    </div>
  );
}
