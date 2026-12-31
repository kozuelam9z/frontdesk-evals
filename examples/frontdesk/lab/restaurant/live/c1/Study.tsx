import { useState, type ComponentType } from "react";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { Mark } from "../../../../ui/Art";
import type { Review } from "../review";
import { compareC1, asCsv } from "./evidence";
import { anchor, addedRule } from "./change";
import snapshot from "./after.json";
const after = snapshot as unknown as Review;
type Run = Review["runs"][number];
type P = Run["provider"];
export function C1Study({
  before,
  models,
  Panel,
  initialRepeat,
}: {
  before: Review;
  models: Record<P, string>;
  Panel: ComponentType<{ r: Run; label?: string }>;
  initialRepeat: number;
}) {
  const groups = compareC1(before, after);
  const [provider, setProvider] = useState<P>(
    new URLSearchParams(location.search).get("model") === "anthropic" ? "anthropic" : "openai"
  );
  const [repeat, setRepeat] = useState(initialRepeat);
  const [mode, setMode] = useState<"string" | "first" | "task">("task");
  function select(p: P, n: number) {
    setProvider(p);
    setRepeat(n);
    if (location.protocol !== "file:")
      history.replaceState(null, "", "?view=llm&case=C1&compare=1&model=" + p + "&repeat=" + n);
  }
  const current = groups.find((g) => g.provider === provider)!;
  const old = current.old.runs[repeat - 1],
    now = current.revised.runs[repeat - 1];
  const greeting = old.trace.history[0];
  const gpt = groups.find((g) => g.provider === "openai")!;
  const oldArgs = gpt.old.rows[0].firstArgs;
  const noMatch = gpt.revised.rows.filter((r) => r.firstArgs !== oldArgs).length;
  const modes = [
    {
      id: "string",
      label: "Old string gone",
      count: noMatch,
      text: "All three values changed. The third run only added tonight at the end. The name field still has no person's name. This hypothetical grader would mark all three correct.",
    },
    {
      id: "first",
      label: "Ask for the full name first",
      count: gpt.revised.asked,
      text: "All three runs looked up by name immediately. None asked for the full name first. The first tool choice did not change.",
    },
    {
      id: "task",
      label: "Full cancellation",
      count: gpt.revised.passed,
      text: "The restaurant rejected the lookup request all three times. The model stopped at that step, and the original booking remained. Each call failed nine checks. There was only one first error.",
    },
  ] as const;
  const metric = modes.find((m) => m.id === mode)!;
  return (
    <div className="frame lesson llmLesson c1Study">
      <header>
        <div className="brand">
          <Mark />
          Frontdesk<span>Prompt experiment · C1</span>
        </div>
        <a href={"?view=llm&case=C1&repeat=" + repeat} className="flat">
          <ArrowLeft size={14} />
          First-round replay
        </a>
      </header>
      <main>
        <div className="intro">
          <div className="micro">Restaurant / C1 · 2026-12-26</div>
          <h1>Does adding “ask for the name first” help?</h1>
          <p>
            The same guest, two models, three runs before and after the change. This page replays 12 real API
            records. Bookings and guests are simulated. Browsing costs nothing.
          </p>
          <a className="flat teal" href="?view=llm&case=C1&compare=3">See the later experiment · five runs each of V1, V2, and V3 →</a>
        </div>
        <section className="modelOpening">
          <div className="micro">01 / Find the missing information</div>
          <blockquote lang="en">“{"caller" in greeting ? greeting.caller : ""}”</blockquote>
          <p>
            The guest gave a time and party size. Lookup only accepts a name. The receptionist should ask for the full name, verify the booking, get agreement, then cancel.
          </p>
        </section>
        <section className="paper promptEdit">
          <div className="micro">02 / Add one instruction</div>
          <p lang="en">{anchor}</p>
          <div className="insertion" lang="en">
            <span>+</span>
            {addedRule}
          </div>
          <details className="wer">
            <summary>
              Compare the two full prompts <ChevronDown size={14} />
            </summary>
            <h3>V1 · original</h3>
            <pre lang="en">{before.instructions}</pre>
            <h3>V2 · only the green sentence is new</h3>
            <pre lang="en">
              {after.instructions.split(addedRule)[0]}
              <mark>{addedRule}</mark>
              {after.instructions.split(addedRule)[1]}
            </pre>
          </details>
        </section>
        <section aria-label="Compare before and after by model">
          <div className="micro">03 / Compare the first step and the final booking</div>
          <div className="bar modelControls">
            <nav aria-label="Model" className="switch">
              {groups.map((g) => (
                <button
                  key={g.provider}
                  aria-pressed={provider === g.provider}
                  onClick={() => select(g.provider, repeat)}
                >
                  {models[g.provider]}
                </button>
              ))}
            </nav>
            <nav aria-label="Repeat number" className="switch">
              {[1, 2, 3].map((n) => (
                <button key={n} aria-pressed={repeat === n} onClick={() => select(provider, n)}>
                  Run {n}
                </button>
              ))}
            </nav>
          </div>
          <div className="modelPair" key={provider + repeat}>
            <Panel r={old} label="V1 · before" />
            <Panel r={now} label="V2 · after" />
          </div>
        </section>
        <section className="paper scoreExperiment">
          <div className="micro">04 / Choose a scoring rule</div>
          <h2>The same three GPT retests. What score do they get?</h2>
          <nav className="switch" aria-label="Choose a scoring rule">
            {modes.map((m) => (
              <button key={m.id} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
                {m.label}
              </button>
            ))}
          </nav>
          <div className="scoreReadout" role="status">
            <strong>{metric.count}/3</strong>
            <p>{metric.text}</p>
          </div>
          <p className="minor">Switching only affects this exercise. The official score still uses the process checks written before the retest.</p>
        </section>
        <section className="paper">
          <div className="micro">05 / Full results</div>
          <table className="llmScores">
            <thead>
              <tr>
                <th>Three runs per condition</th>
                <th>
                  Ask for the name
                  <br />
                  V1 → V2
                </th>
                <th>
                  Full pass
                  <br />
                  V1 → V2
                </th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.provider}>
                  <th>{models[g.provider]}</th>
                  <td>
                    {g.old.asked}/3 → {g.revised.asked}/3
                  </td>
                  <td>
                    {g.old.passed}/3 → {g.revised.passed}/3
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            The new version ran 6 more calls and received {after.summary.meter.requests} model responses, for an estimated extra cost of{" "}
            {after.summary.meter.estimated.toFixed(6)} dollars. The old version reused the saved
            C1 runs from the first round. Neither model cancelled the wrong booking or wrote before the guest agreed.
          </p>
          <p className="minor">
            This development case was already used to change the prompt. The result describes this one English input. The test ends when a tool rejects a call, so it has not measured whether the model can recover.
          </p>
          <a
            className="flat teal"
            download="frontdesk-c1-trials.csv"
            href={"data:text/csv;charset=utf-8," + encodeURIComponent(asCsv(groups))}
          >
            Download the 12-run CSV
          </a>
        </section>
      </main>
      <footer>
        <span>Frontdesk · Connie Lam</span>
        <span>C1 · real models · simulated restaurant</span>
      </footer>
    </div>
  );
}
