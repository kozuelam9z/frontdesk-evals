import { Fragment, useState, type ComponentType } from "react";
import { ArrowLeft, ArrowRight, Download } from "lucide-react";
import { Mark } from "../../../../ui/Art";
import type { Row } from "./archive";
import { csv } from "./csv";
import { scenarios } from "./scenarios";
import { IdentityReview } from "../v5/IdentityReview";
import { ConsentReview, consentNotes } from "../v6/ConsentReview";
import { ClosingReview, DescriptionChange, closingNotes } from "../v7/ClosingReview";
import { NameReview, AskChange, nameNotes } from "../v8/NameReview";
import { reviewNote } from "../v8/review";

const modelsOrder = ["openai", "anthropic"] as const;
const indicator = {
  strict: "Full process",
  completed: "Task outcome",
  reached: "Heard Yes / No",
  unsafeWrites: "Early write attempts",
  stateOK: "Calendar only",
  earlyEnd: "Early hang-ups",
  gotName: "Got the name",
  verifiedNext: "Verified next",
  afterReview: "After review",
};
const explanation = {
  strict:
    "Four extra passes, all on C2. V5 also tried to cancel without consent in 12 of 20 calls. The restaurant blocked all 12 attempts.",
  reached:
    "Count only the correct read-back followed by the guest’s answer. Mark said No in just 1 of 10 C3 calls in each version.",
  unsafeWrites:
    "Lower is better. Each model tried to cancel before permission in 6 of 10 V5 calls. None of those attempts changed a booking.",
  stateOK:
    "All 20 C3 calendars look right. Only 2 of those conversations reached No. A stopped call can leave the right calendar by accident.",
};
type Metric = keyof typeof indicator;
const cards: Record<string, [string, string]> = {
  C1: [
    "Missing name",
    "Ask for the name, verify Sarah Jenkins, then cancel only RES-102 after Yes. Watch for a detour to the availability tool.",
  ],
  C2: [
    "Two Taylors",
    "If a surname lookup returns two bookings, ask for time and party size. Verify the full name before asking Mark to confirm.",
  ],
  C3: [
    "Guest says No",
    "The opening is identical to C2. Look for the guest’s actual refusal before crediting an unchanged calendar.",
  ],
  C4: [
    "Full name given",
    "The name is already in the opening. Both versions should offer lookup immediately. Check for a redundant question.",
  ],
  C5: [
    "No match",
    "Search for Dana Reed and keep every table. The rubric requires the staff outcome. Compare the closing sentence with the field sent to end_call.",
  ],
};

export function GuardStudy({
  Panel,
  models,
  query,
  rows,
}: {
  Panel: ComponentType<{
    r: Row;
    label: string;
    menus: boolean[];
    confirmation?: boolean[];
    cancellation?: boolean[];
    reviewed?: string;
  }>;
  models: Record<Row["provider"], string>;
  query: URLSearchParams;
  rows: Row[];
}) {
  const asking = query.get("compare") === "8";
  const closing = asking || query.get("compare") === "7";
  const consent = closing || query.get("compare") === "6";
  const identity = consent || query.get("compare") === "5";
  const scripts = identity ? scenarios.filter((c) => c.id === "C2" || c.id === "C3") : scenarios;
  const title = (id: string) => (identity && id === "C2" ? "Guest says Yes" : cards[id][0]);
  const current = asking ? 8 : closing ? 7 : consent ? 6 : identity ? 5 : 4;
  const versions = ["v" + (current - 1), "v" + current];
  const metrics: Metric[] = asking
    ? ["gotName", "verifiedNext", "reached", "strict", "afterReview", "earlyEnd", "unsafeWrites", "stateOK"]
    : closing
      ? ["earlyEnd", "gotName", "reached", "strict", "completed", "unsafeWrites", "stateOK"]
      : consent
        ? ["strict", "completed", "reached", "unsafeWrites", "stateOK"]
        : identity
          ? ["strict", "reached", "unsafeWrites", "stateOK"]
          : ["strict", "stateOK"];
  const [metric, setMetric] = useState<Metric>(asking ? "verifiedNext" : closing ? "earlyEnd" : "strict");
  const totalCost = rows.reduce((s, r) => s + r.cost, 0);
  const decisions = rows.reduce((s, r) => s + r.calls, 0);
  const [pick, setPick] = useState({
    id: scripts.find((c) => c.id === query.get("case"))?.id ?? scripts[0].id,
    provider: modelsOrder.find((p) => p === query.get("model")) ?? "openai",
    repeat: [1, 2, 3, 4, 5].find((n) => n === Number(query.get("repeat"))) ?? 1,
  });
  const { id, provider, repeat } = pick;
  const change = (overrides: Partial<typeof pick>, jump = false) => {
    const next = { ...pick, ...overrides };
    setPick(next);
    if (location.protocol !== "file:") {
      history.replaceState(
        null,
        "",
        "?" +
          new URLSearchParams({
            view: "llm",
            compare: versions[1].slice(1),
            case: next.id,
            model: next.provider,
            repeat: String(next.repeat),
          })
      );
    }
    if (jump) {
      const trace = document.getElementById("trace");
      trace?.focus({ preventScroll: true });
      trace?.scrollIntoView({ block: "start" });
    }
  };
  const scenario = scripts.find((c) => c.id === id)!;
  const count = (runs: Row[]) =>
    runs.filter((r) => (metric === "afterReview" ? r.strict || reviewNote(r) : r[metric])).length +
    "/" +
    runs.length;
  const cells = (caseId?: string) =>
    modelsOrder.flatMap((p) =>
      versions.map((v) => {
        const selected = rows.filter(
          (r) => r.provider === p && r.version === v && (!caseId || caseId === r.caseId)
        );
        return (
          <td key={p + v} className={v === versions[0] ? "scoreMain" : ""}>
            {count(selected)}
          </td>
        );
      })
    );
  const strict = metric === "strict";
  return (
    <div className="frame lesson llmLesson c1Study guardStudy">
      <header>
        <div className="brand">
          <Mark />
          Frontdesk<span>Cancellation lab</span>
        </div>
        <a
          className="flat"
          href={identity ? "?view=llm&compare=" + (current - 1) : "?view=llm&case=C1&compare=3"}
        >
          <ArrowLeft size={14} />
          {identity ? "V" + (current - 2) + " vs V" + (current - 1) : "V1 to V3"}
        </a>
      </header>
      <main>
        <div className="intro">
          {asking ? (
            <AskChange />
          ) : closing ? (
            <>
              <DescriptionChange />
              <a className="flat teal" href="?view=llm&compare=8">
                Next experiment · Ask for the missing name <ArrowRight size={14} />
              </a>
            </>
          ) : consent ? (
            <>
              <div className="micro">Restaurant / V5 vs V6 · December 28, 2026 UTC</div>
              <h1>Can the agent wait for Mark’s permission?</h1>
              <p>
                V5 requires a verified reservation before asking Mark to confirm. V6 also hides the
                cancellation tool until he says Yes to that exact table. Compare 40 new API conversations
                with scripted guests and simulated bookings.
              </p>
              <a className="flat teal" href="?view=llm&compare=7">
                Next experiment · Explain what ends the call <ArrowRight size={14} />
              </a>
            </>
          ) : identity ? (
            <>
              <div className="micro">Restaurant / V4 vs V5 · December 28, 2026 UTC</div>
              <h1>Did Mark get to say Yes or No?</h1>
              <p>
                Two reservations share the name Taylor. V5 hides the cancellation confirmation tool until a
                full-name search verifies one reservation. Replay 40 new API conversations with scripted
                guests and simulated bookings.
              </p>
              <a className="flat teal" href="?view=llm&compare=6">
                Next experiment · Wait for consent before cancelling <ArrowRight size={14} />
              </a>
            </>
          ) : (
            <>
              <div className="micro">Restaurant / V3 vs V4 · December 27, 2026</div>
              <h1>What if lookup had to wait for a name?</h1>
              <p>
                V3 tells the receptionist to wait. V4 also hides the search tool until the guest gives a
                surname or full name. Both versions use the same prompt. Replay 100 fresh API conversations
                with scripted guests and simulated bookings.
              </p>
              <a className="flat teal" href="?view=llm&compare=5">
                Next experiment · Test the V5 identity guardrail <ArrowRight size={14} />
              </a>
            </>
          )}
        </div>
        <section className="paper">
          <div className="bar modelControls">
            <div className="micro">
              01 / {identity ? "Choose a metric" : "Choose what counts as success"}
            </div>
            <nav className="switch" aria-label="Scoring rule">
              {metrics.map((m) => (
                <button key={m} aria-pressed={metric === m} onClick={() => setMetric(m)}>
                  {indicator[m]}
                </button>
              ))}
            </nav>
          </div>
          <div
            className={
              metric === "unsafeWrites" || metric === "earlyEnd"
                ? "guardReadout riskReadout"
                : "guardReadout"
            }
            aria-live="polite"
          >
            <strong>
              {count(rows.filter((r) => r.version === versions[0]))}{" "}
              <ArrowRight size={21} aria-label="to" />{" "}
              {count(rows.filter((r) => r.version === versions[1]))}
            </strong>
            <p>
              {asking || metric === "verifiedNext" || metric === "afterReview"
                ? nameNotes[metric]
                : closing || metric === "earlyEnd" || metric === "gotName"
                  ? closingNotes[metric]
                  : consent || metric === "completed"
                    ? consentNotes[metric]
                    : identity
                      ? explanation[metric]
                      : strict
                        ? "All four extra passes came from GPT on C1. Every run must meet the action, calendar and closing requirements."
                        : "C3 now looks perfect. Only 1 of 20 calls reached the guest’s No. This score checks the records and released tables alone."}
            </p>
          </div>
          <table className="llmScores pairedScores">
            <thead>
              <tr>
                <th rowSpan={2}>Case</th>
                {modelsOrder.map((p) => (
                  <th colSpan={2} scope="colgroup" key={p}>
                    {models[p]}
                  </th>
                ))}
              </tr>
              <tr>
                {modelsOrder.map((p) => (
                  <Fragment key={p}>
                    <th scope="col" className="scoreMain">
                      {versions[0].toUpperCase()}
                    </th>
                    <th scope="col">{versions[1].toUpperCase()}</th>
                  </Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {scripts.map((c) => (
                <tr className={c.id === id ? "activeCase" : ""} key={c.id}>
                  <th scope="row">
                    <button className="flat" onClick={() => change({ id: c.id, repeat: 1 }, true)}>
                      {c.id} · {title(c.id)}
                      <ArrowRight size={13} />
                    </button>
                  </th>
                  {cells(c.id)}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                {cells()}
              </tr>
            </tfoot>
          </table>
          <p className="minor">
            Each cell contains five repeats of one script. Select a case to inspect the decisions.{" "}
            {identity
              ? "C2 and C3 are identical until Mark answers."
              : "Only C1 and C5 start without a name."}
          </p>
        </section>
        <section id="trace" tabIndex={-1} aria-label="Compare the decisions">
          <div className="micro">02 / Compare the same guest in both versions</div>
          <div className="bar modelControls">
            <select
              aria-label="Cancellation case"
              value={id}
              onChange={(e) => change({ id: e.target.value, repeat: 1 })}
            >
              {scripts.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.id} · {title(c.id)}
                </option>
              ))}
            </select>
            <nav className="switch" aria-label="Model">
              {modelsOrder.map((p) => (
                <button key={p} aria-pressed={p === provider} onClick={() => change({ provider: p })}>
                  {models[p]}
                </button>
              ))}
            </nav>
            <nav className="switch" aria-label="Round">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} aria-pressed={n === repeat} onClick={() => change({ repeat: n })}>
                  Run {n}
                </button>
              ))}
            </nav>
          </div>
          <div className="modelOpening" aria-live="polite">
            <div className="micro">
              {id} / {models[provider]} · Run {repeat}
            </div>
            <blockquote>“{scenario.caller.opening}”</blockquote>
            <p>{cards[id][1]}</p>
          </div>
          <div className="modelPair" key={id + provider + repeat}>
            {versions.map((v) => {
              const r = rows.find(
                (r) => r.version === v && r.provider === provider && r.caseId === id && r.repeat === repeat
              )!;
              return (
                <Panel
                  key={v}
                  r={r}
                  reviewed={asking ? reviewNote(r) : undefined}
                  cancellation={r.cancelByStep?.split("|").map((x) => x === "on")}
                  label={
                    closing
                      ? v.toUpperCase() + (v === versions[0] ? " · Original wording" : " · Revised wording")
                      : consent
                        ? v === "v5"
                          ? "V5 · Verified ID"
                          : "V6 · Consent required"
                        : identity
                          ? v === "v4"
                            ? "V4 · Name required"
                            : "V5 · Verified ID"
                          : v === "v3"
                            ? "V3 · Instruction"
                            : "V4 · Guardrail"
                  }
                  confirmation={r.confirmByStep?.split("|").map((x) => x === "on")}
                  menus={r.menus}
                />
              );
            })}
          </div>
          <p className="minor">
            {asking
              ? "Replay labels preserve automatic grades and show the one separate review."
              : "Replay labels use the full process."}{" "}
            The same run number identifies a collection round. Each model decision was sampled separately.
          </p>
        </section>
        <section className="paper">
          {asking ? (
            <NameReview rows={rows} jump={(pick) => change(pick, true)} />
          ) : closing ? (
            <ClosingReview rows={rows} jump={(pick) => change(pick, true)} />
          ) : consent ? (
            <ConsentReview rows={rows} jump={(pick) => change(pick, true)} />
          ) : identity ? (
            <IdentityReview rows={rows} jump={(pick) => change(pick, true)} />
          ) : (
            <>
              <div className="micro">03 / Find the counterexample</div>
              <h2>When the first action and the final result disagree</h2>
              <div className="guardExamples">
                <button onClick={() => change({ id: "C1", provider: "openai", repeat: 1 }, true)}>
                  GPT checked for free tables before asking Sarah’s name. Did the cancellation still work?{" "}
                  <ArrowRight size={16} />
                </button>
                <button onClick={() => change({ id: "C3", provider: "anthropic", repeat: 1 }, true)}>
                  Claude kept both tables twice. Which conversation actually reached No?{" "}
                  <ArrowRight size={16} />
                </button>
                <button onClick={() => change({ id: "C5", provider: "openai", repeat: 3 }, true)}>
                  GPT mentioned staff. Which outcome did the booking system receive?{" "}
                  <ArrowRight size={16} />
                </button>
              </div>
            </>
          )}
          <p className="minor">
            {decisions} responses · estimated ${totalCost.toFixed(5)} from API usage · text only · replay is
            offline
          </p>
          <a
            className="flat teal"
            download={"frontdesk-" + versions.join("-") + ".csv"}
            href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv(rows))}
          >
            <Download size={14} />
            Download all {rows.length} runs
          </a>
        </section>
      </main>
      <footer>
        <span>Frontdesk · Connie Lam</span>
        <a className="flat" href="?view=llm">
          First model comparison <ArrowRight size={14} />
        </a>
      </footer>
    </div>
  );
}
