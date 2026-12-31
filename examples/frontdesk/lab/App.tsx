import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  PencilLine,
  Play,
  RotateCcw,
  Scissors,
  Square,
  Stethoscope,
  Utensils,
  X,
  type LucideIcon,
} from "lucide-react";
import { businesses, clock, industries, services, type Business } from "../agent/business";
import { words } from "../agent/session";
import { Mark } from "../ui/Art";
import { speak } from "../ui/voice";
import { compare, scenarios, trials, type Comparison, type Result, type Trial } from "./experiment";

type T = (english: string) => string;
const icons: Record<Business, LucideIcon> = { restaurant: Utensils, salon: Scissors, clinic: Stethoscope };
const all = trials.map(compare);
const paired = all.filter((r) => r.trial.group === "pairs");
const extra = all.filter((r) => r.trial.group === "probe");
const count = (rows: Comparison[], key: "baseline" | "changed") =>
  rows.filter((row) => row[key].ok).length + "/" + rows.length;

function label(value: string | number | null | undefined, t: T) {
  if (typeof value === "number") return clock(value);
  if (value === "checkup") return t("Checkup");
  if (value === "cleaning") return t("Cleaning");
  return value || "—";
}
function field(b: Business, row: Result["offered"]) {
  if (b === "salon") return row?.providerName;
  return b === "clinic" ? row?.service : row?.time;
}
function save(payload: unknown, file: string) {
  const uri = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" })
  );
  const link = document.createElement("a");
  link.download = file;
  link.href = uri;
  link.click();
  setTimeout(() => URL.revokeObjectURL(uri), 1000);
}

function Playback({ lines, t }: { lines: string[]; t: T }) {
  const controller = useRef<AbortController | null>(null);
  const [playing, set] = useState(false);
  const [error, warn] = useState(false);
  useEffect(() => {
    const stop = () => controller.current?.abort();
    window.addEventListener("pagehide", stop);
    return () => {
      stop();
      window.removeEventListener("pagehide", stop);
    };
  }, []);
  async function toggle() {
    if (playing) {
      controller.current?.abort();
      return;
    }
    const task = new AbortController();
    controller.current = task;
    set(true);
    warn(false);
    try {
      for (const [i, line] of lines.entries()) {
        if (!(await speak(line, task.signal, i > 0))) {
          warn(true);
          break;
        }
      }
    } catch {
      if (!task.signal.aborted) warn(true);
    } finally {
      set(false);
    }
  }
  return (
    <>
      <button className="listen" onClick={toggle}>
        {playing ? <Square size={13} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
        {playing ? t("Stop") : t("Play exchange")}
      </button>
      {error && (
        <span role="status">
          {t("Voice unavailable. Read the lines above.")}
        </span>
      )}
    </>
  );
}

function Transcript({ row, t, edit }: { row: Comparison; t: T; edit: () => void }) {
  const { trial, baseline } = row;
  const firstOffer = words(baseline.trace)[2].text;
  return (
    <section className="call">
      <div className="calltop">
        <span>{businesses[trial.business].name}</span>
        <span className="micro">
          {trial.group === "custom" ? t("Your line") : t("Call ") + trial.id}
        </span>
      </div>
      <div className="dialogue">
        <div className="speaker">
          Ava <span>{t("Receptionist")}</span>
        </div>
        <p lang="en">{firstOffer}</p>
        <div className="speaker">
          Alex <span>{t("Caller")}</span>
        </div>
        <blockquote lang="en">“{trial.correction}”</blockquote>
      </div>
      <div className="line-controls">
        {trial.group !== "custom" && <Playback lines={[firstOffer, trial.correction]} t={t} />}
        <button className="flat" onClick={edit}>
          <PencilLine size={15} />
          {t("Try your wording")}
        </button>
      </div>
    </section>
  );
}

function Editor({
  trial,
  t,
  submit,
  cancel,
}: {
  trial: Trial;
  t: T;
  submit: (text: string) => void;
  cancel: () => void;
}) {
  const [text, set] = useState(trial.correction);
  return (
    <form
      className="call editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) submit(text.trim());
      }}
    >
      <div className="micro">{t("Your own test")}</div>
      <h2>
        {label(trial.from.value, t)} → {label(trial.goal.value, t)}
      </h2>
      <label htmlFor="correction">
        {t("Keep this goal. Ask for the change in your own words, in English.")}
      </label>
      <textarea
        autoFocus
        id="correction"
        lang="en"
        maxLength={160}
        value={text}
        onChange={(e) => set(e.target.value)}
      />
      <p>
        {t("Fictional details only. This test stays in your browser and out of the scores.")}
      </p>
      <div className="line-controls">
        <button className="listen" type="submit" disabled={!text.trim()}>
          {t("Run both versions")}
          <ArrowRight size={15} />
        </button>
        <button className="flat" type="button" onClick={cancel}>
          {t("Cancel")}
        </button>
      </div>
    </form>
  );
}

function Question({ trial, t, pick }: { trial: Trial; t: T; pick: (answer: string | number) => void }) {
  const questions = {
    restaurant: t("What time does Alex want?"),
    salon: t("Which stylist does Alex want?"),
    clinic: t("Which visit does Alex want?"),
  };
  return (
    <div className="question">
      <div className="micro">{t("01  /  Your call")}</div>
      <h2>{questions[trial.business]}</h2>
      <p>{t("Pick the offer Ava should make next.")}</p>
      <div className="choices">
        {scenarios[trial.business].values.map(({ value }) => (
          <button key={value} onClick={() => pick(value)}>
            {label(value, t)}
            <ArrowRight size={18} />
          </button>
        ))}
      </div>
      <small>
        {t("Each case has a target set before the agent runs.")}
      </small>
    </div>
  );
}

function Verdict({ ok, t }: { ok: boolean; t: T }) {
  return (
    <span className={ok ? "yes" : "no"}>
      {ok ? <Check size={15} /> : <X size={15} />}
      {ok ? t("Match") : t("Miss")}
    </span>
  );
}

function Review({
  row,
  t,
  answer,
  showBoth,
  next,
  improve,
}: {
  row: Comparison;
  t: T;
  answer: string | number | null;
  showBoth: boolean;
  next: () => void;
  improve: () => void;
}) {
  const { baseline: a, changed: b, trial } = row;
  const why = {
    restaurant: t("The parser takes the first time it hears."),
    salon: t("When both names appear, the parser favors Jamie."),
    clinic: t("When both services appear, the parser favors a checkup."),
  };
  const same = a.parsed === b.parsed;
  const reason = !showBoth
    ? why[trial.business]
    : trial.group === "custom"
      ? t("The target stays fixed even if you change the meaning. A request for clarification can also miss this exact target.")
      : trial.group === "probe"
        ? t("This sentence has no “instead of”. The new rule never runs, so both versions miss the request.")
        : t("The new rule drops the value after “instead of” when it matches the open offer.");
  const heading =
    trial.group === "custom" && !a.ok && !b.ok
      ? t("Neither run met the target.")
      : !showBoth
        ? a.ok
          ? t("Ava got it right.")
          : t("Ava missed the change.")
        : b.ok
          ? a.ok
            ? t("Both versions match.")
            : t("The new offer matches.")
          : same
            ? t("The change didn’t help.")
            : t("The target is still unmet.");
  const results = showBoth ? [a, b] : [a];
  const value = (v: string | number | null | undefined) => label(v, t);
  return (
    <div className="review">
      <div className="micro">
        {showBoth ? t("03  /  Replay") : t("02  /  Original run")}
      </div>
      <h2>{heading}</h2>
      <p>
        {answer !== null && (
          <>
            {t("Your pick")} <b>{value(answer)}</b> ·{" "}
          </>
        )}
        {t("Target")} <b>{value(trial.goal.value)}</b>
      </p>
      <table>
        <thead>
          <tr>
            <th>{t("Evidence")}</th>
            <th>{t("Original")}</th>
            {showBoth && <th>{t("New rule")}</th>}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>{t("Ava offered")}</th>
            {results.map((r, i) => (
              <td key={i}>{value(field(trial.business, r.offered))}</td>
            ))}
          </tr>
          <tr>
            <th>{t("Calendar")}</th>
            {results.map((r, i) => (
              <td key={i}>{value(field(trial.business, r.row))}</td>
            ))}
          </tr>
          <tr>
            <th>{t("Call vs. calendar")}</th>
            {results.map((r, i) => (
              <td key={i}>{r.row ? <Verdict ok={r.consistent} t={t} /> : "—"}</td>
            ))}
          </tr>
          <tr>
            <th>{t("Caller’s goal")}</th>
            {results.map((r, i) => (
              <td key={i}>
                <Verdict ok={r.ok} t={t} />
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="why">
        {reason}{" "}
        {!showBoth &&
          t("A scripted “yes” accepts whatever Ava offers.")}
      </p>
      <button className="primary" onClick={showBoth ? next : improve}>
        {showBoth ? t("Next call") : t("Test one change")}
        <ArrowRight size={17} />
      </button>
    </div>
  );
}

function Evidence({ row, t, both }: { row: Comparison; t: T; both: boolean }) {
  const [view, choose] = useState<"baseline" | "changed">("baseline");
  const r = row[both ? view : "baseline"];
  return (
    <details className="trace">
      <summary>
        {t("Inspect the call trace")}
        <ChevronDown size={16} />
      </summary>
      <div className="tracebody">
        <div className="flex">
          {both && (
            <div className="switch">
              <button aria-pressed={view === "baseline"} onClick={() => choose("baseline")}>
                {t("Original")}
              </button>
              <button aria-pressed={view === "changed"} onClick={() => choose("changed")}>
                {t("New rule")}
              </button>
            </div>
          )}
          <button
            className="flat"
            onClick={() => save({ trial: row.trial, result: r }, "frontdesk-" + row.trial.id + ".json")}
          >
            <Download size={16} /> {t("Trace JSON")}
          </button>
        </div>
        <div className="tracegrid">
          <div>
            {r.trace.events.map((event, i) =>
              event.kind === "tool" ? (
                <details className="tool" key={i}>
                  <summary>
                    <ChevronRight size={14} />
                    {event.name}
                  </summary>
                  <pre>{JSON.stringify(event, null, 2)}</pre>
                </details>
              ) : (
                <p key={i} lang="en">
                  <strong>{event.kind === "agent" ? "Ava" : "Alex"}</strong> {event.text}
                </p>
              )
            )}
          </div>
          <div>
            <h3>{t("Before the scripted yes")}</h3>
            <p>
              {t("Parsed value")} <b>{label(r.parsed, t)}</b> · {t("Writes")}{" "}
              <b>{r.wrote}</b>
            </p>
            <p>
              {t("Expected offer")} <Verdict ok={r.offerOK} t={t} />
            </p>
            <h3>{t("After the call")}</h3>
            <p>
              {t("Call checker")} · <b>{r.upstream ?? "—"}</b>
            </p>
            {r.checks.map((c) => (
              <p key={c.key} lang="en">
                {c.name} · <b>{c.grade}</b>
              </p>
            ))}
            {r.row && (
              <p lang="en">
                {services[r.row.service]} · {r.row.providerName} · {clock(r.row.time)} · {r.row.minutes} min
              </p>
            )}
            <p>
              {t("Expected booking")} <Verdict ok={r.booked} t={t} />
            </p>
          </div>
        </div>
      </div>
    </details>
  );
}

function Results({ t, open }: { t: T; open: (trial: Trial) => void }) {
  const [expanded, toggle] = useState(false);
  return (
    <section className="results">
      <div className="resultshead">
        <h2>{t("What the checks caught")}</h2>
        <button
          aria-expanded={expanded}
          aria-controls="all"
          onClick={() => toggle(!expanded)}
          className="flat"
        >
          {expanded ? t("Hide cases") : t("View all 15 cases")}
          <ChevronDown size={16} />
        </button>
      </div>
      <div className="stats">
        <div>
          <strong>
            {paired.filter((r) => r.baseline.consistent).length}/{paired.length}
          </strong>
          <div>
            <b>{t("Consistent bookings")}</b>
            <p>
              {t("Ava’s promise, tool result and calendar agreed.")}
            </p>
          </div>
        </div>
        <div>
          <strong className="rust">{count(paired, "baseline")}</strong>
          <div>
            <b>{t("Matched the caller")}</b>
            <p>
              {t("We also checked the offer against the caller’s target.")}
            </p>
          </div>
        </div>
        <div>
          <strong className="teal">{count(paired, "changed")}</strong>
          <div>
            <b>{t("After one rule change")}</b>
            <p>
              {t("Same calls and targets, with a rule for “instead of”.")}
            </p>
          </div>
        </div>
      </div>
      <div className="limit">
        <p>
          <b>
            {t("Where it still breaks")} · {count(extra, "changed")}
          </b>{" "}
          {t("Three more callers avoided “instead of”. Both versions missed all three changes.")}
        </p>
        <button className="flat" onClick={() => open(extra[0].trial)}>
          {t("Try one")}
          <ArrowRight size={16} />
        </button>
      </div>
      <div id="all" hidden={!expanded}>
        {[paired, extra].map((rows, i) => (
          <div key={i}>
            <h3>
              {i === 0
                ? t("12 paired examples")
                : t("3 other phrasings")}
            </h3>
            <div className="matrix labels">
              <span>{t("Caller correction")}</span>
              <span>{t("Target")}</span>
              <span>{t("Original")}</span>
              <span>{t("New rule")}</span>
            </div>
            {rows.map(({ trial, baseline, changed }) => (
              <button key={trial.id} className="matrix" onClick={() => open(trial)}>
                <span lang="en">
                  <code>{trial.id}</code>
                  {trial.correction}
                </span>
                <span>{label(trial.goal.value, t)}</span>
                <Verdict ok={baseline.ok} t={t} />
                <Verdict ok={changed.ok} t={t} />
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        ))}
        <button
          className="flat export"
          onClick={() => save({ mode: "scripted-text", cases: all }, "frontdesk-study.json")}
        >
          <Download size={16} />
          {t("Download all runs")}
        </button>
      </div>
      <details className="method">
        <summary>
          {t("How I ran this evaluation")}
          <ChevronDown size={16} />
        </summary>
        <div>
          <p>
            {t("I varied one detail in each business, in both directions and both word orders. That gives 12 scripted examples. I set the target first and ran each version on a fresh in-memory calendar.")}
          </p>
          <p>
            {t("Before confirmation, I check the new offer, unchanged details and zero writes. Clinic cases also require verification before lookup. A scripted yes accepts the next offer, even when it is wrong. I then check for one matching booking and audit what Ava said against the tool results and saved record.")}
          </p>
          <p>
            {t("The call checker scores the configured call evidence. Frontdesk adds the calendar and consent checks. I supplied a separate target for what the caller meant. Only the experimental planner changes between runs. The full demo still uses the baseline.")}
          </p>
          <p>
            {t("I used the 12 cases to develop the rule. The three other phrasings illustrate its limits. These are fictional English text turns. Optional browser narration is synthetic. This study measures neither real calls nor a hosted model.")}
          </p>
          <code>node examples/frontdesk/lab/build.mjs --test</code>
        </div>
      </details>
    </section>
  );
}

function App() {
  const t: T = (en) => en;
  const [trial, setTrial] = useState(trials[0]);
  const [answer, pick] = useState<string | number | null>(null);
  const [stage, setStage] = useState<"predict" | "original" | "compare">("predict");
  const [editing, edit] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const row = useMemo(() => compare(trial), [trial]);
  const index = trials.findIndex((item) => item.id === trial.id);
  const siblings = trials.filter((item) => item.business === trial.business);
  const variant = siblings.indexOf(trials[index]);
  const alt = siblings[variant === 4 ? 0 : variant % 2 === 0 ? variant + 1 : variant - 1];
  const nextBusiness = industries[(industries.indexOf(trial.business) + 1) % industries.length];
  const nextTrial = trials.filter((item) => item.business === nextBusiness)[variant];

  function select(next: Trial, mode: typeof stage = "predict", reveal = false) {
    setTrial(next);
    setStage(mode);
    pick(null);
    edit(false);
    if (reveal) panel.current?.scrollIntoView({ block: "start" });
  }
  useEffect(() => {
    if (stage !== "predict" && !editing && matchMedia("(max-width: 740px)").matches) {
      document.querySelector(".outcome")?.scrollIntoView({ block: "nearest" });
    }
  }, [stage, trial, editing]);

  const b = trial.business;
  return (
    <div className="frame">
      <header>
        <div className="brand">
          <Mark />
          Frontdesk<span>Connie Lam</span>
        </div>
        <nav>
          <a href="Frontdesk.html" target="_blank" rel="noreferrer">
            {t("Open the full demo")} <ArrowUpRight size={16} />
          </a>
          <span className="note">English</span>
        </nav>
      </header>
      <main>
        <section className="intro">
          <div className="micro">
            {t("One example")} <span>/</span> {t("A changed request")}
          </div>
          <h1>{t("Did Ava book the time the caller asked for?")}</h1>
          <p>
            {t("The caller first wants 6 PM, then changes to 8 PM. Pick the time Ava should offer, then see what she actually booked.")}
          </p>
        </section>
        <div ref={panel} className="work">
          <div className="bar">
            <div className="tabs" role="group" aria-label={t("Business")}>
              {industries.map((x) => {
                const Icon = icons[x];
                return (
                  <button
                    key={x}
                    aria-pressed={b === x}
                    onClick={() => select(trials.find((r) => r.business === x)!)}
                  >
                    <Icon size={17} />
                    {t(businesses[x].title)}
                  </button>
                );
              })}
            </div>
            <span className="note">{t("Scripted example · No real booking")}</span>
          </div>
          <div className="split">
            {editing ? (
              <Editor
                trial={trial}
                t={t}
                cancel={() => edit(false)}
                submit={(correction) => select({ ...trial, correction, group: "custom" }, "compare")}
              />
            ) : (
              <Transcript key={trial.id + trial.correction} row={row} t={t} edit={() => edit(true)} />
            )}
            <section className="outcome" aria-live="polite">
              {editing ? (
                <div className="question">
                  <div className="micro">{t("Fixed target")}</div>
                  <h2>{t("Can you break the rule?")}</h2>
                  <p>
                    {t("Mention the old and new values in a different order. Try a sentence without “instead of”.")}
                  </p>
                </div>
              ) : stage === "predict" ? (
                <Question
                  trial={trial}
                  t={t}
                  pick={(choice) => {
                    pick(choice);
                    setStage("original");
                  }}
                />
              ) : (
                <Review
                  row={row}
                  t={t}
                  answer={answer}
                  showBoth={stage === "compare"}
                  improve={() => setStage("compare")}
                  next={() => select(nextTrial, "predict", true)}
                />
              )}
            </section>
          </div>
          <div className="under">
            {!editing && trial.group !== "custom" && (
              <button
                className="flat"
                onClick={() => select(alt, stage === "compare" ? "compare" : "predict")}
              >
                <ArrowLeftRight size={15} />
                {trial.group === "probe"
                  ? t("Try “instead of”")
                  : t("Flip word order")}
              </button>
            )}
            {stage !== "predict" && !editing && (
              <button className="flat" onClick={() => select(trials[index])}>
                <RotateCcw size={14} />
                {t("Reset")}
              </button>
            )}
            {stage !== "predict" && !editing && (
              <Evidence key={trial.id + trial.correction} row={row} t={t} both={stage === "compare"} />
            )}
          </div>
        </div>
        <Results t={t} open={(trial) => select(trial, "compare", true)} />
      </main>
      <footer>
        <span>{t("An experiment by Connie Lam")}</span>
        <span>
          {t("Fictional calls · Browser narration · No live bookings")}
        </span>
      </footer>
    </div>
  );
}
createRoot(document.getElementById("app")!).render(<App />);
