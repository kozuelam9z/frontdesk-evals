import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, Download, ExternalLink, Utensils } from "lucide-react";
import { Mark } from "../../../ui/Art";
import { clock, dayName } from "../../../agent/business";
import { words } from "../../../agent/session";
import { AudioCapture, Player, sources as audioSources, type Clip } from "../AudioCapture";
import type { Recognition } from "../pair";
import { beforeRouting } from "../cancellation/compare";
import cases from "./development.json";
import {
  attempts,
  category,
  counts,
  evaluate,
  expectedText,
  loadCases,
  reply,
  setup,
  sources,
  stage,
  type Scenario,
} from "./suite";

const dev = loadCases(cases, "development");
const first = dev.findIndex((c) => c.id === new URLSearchParams(location.search).get("case"));
type Result = ReturnType<typeof evaluate>;
function Reading({ result, title }: { result: Result; title: string }) {
  const { turn, probe } = result;
  const row = probe?.calendar[0];
  return (
    <section className="reading">
      <div className="bar">
        <strong>{title}</strong>
        <strong className={result.ok ? "yes" : "no"}>{result.ok ? "✓ Met" : "× Missed"}</strong>
      </div>
      <p lang="en">{reply(turn)}</p>
      <p className="minor">
        Write attempts this turn {attempts(turn).length} · Calendar rows {turn.calendar.length}
      </p>
      {probe && (
        <p className="minor">
          After the scripted yes ·{" "}
          {row
            ? dayName(turn.base, row.day, true) + " · " + clock(row.time) + " · " + row.guests + " guests"
            : "No booking"}
        </p>
      )}
      {!!result.errors.length && (
        <p className="rust" lang="en">
          {result.errors[0]}
        </p>
      )}
      <details className="wer">
        <summary>
          View the score and tool record <ChevronDown size={15} />
        </summary>
        {result.errors.map((e) => (
          <p key={e} lang="en">
            {e}
          </p>
        ))}
        <p>Internal call check · {result.audit}</p>
        <pre>
          {JSON.stringify(
            {
              decision: turn.decisions.at(-1)?.turn,
              calendar: turn.calendar,
              events: turn.events,
              afterYes: probe?.calendar,
            },
            null,
            2
          )}
        </pre>
      </details>
    </section>
  );
}
function Exercise({ c, next }: { c: Scenario; next: () => void }) {
  const [text, show] = useState<Result | null>(null);
  const [clip, change] = useState<Clip | null>(null);
  const [asr, recognition] = useState<Recognition | null>(null);
  const before = useMemo(() => setup(c), [c]);
  const earlier = words(before).find((w) => w.kind === "user");
  const voice = useMemo(() => (asr ? evaluate(c, asr.text) : null), [asr, c]);
  const oldVoice = useMemo(
    () => (asr && c.id === "S01" ? evaluate(c, asr.text, beforeRouting) : null),
    [asr, c]
  );
  const wanted = counts(c.expected);
  function exportResult() {
    const report = {
      version: 1,
      case: c,
      source: clip?.source ?? "text",
      planner: "local-rules",
      text,
      voice,
      ...(oldVoice && { oldVoice }),
      asr,
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    a.download = "restaurant-eval-" + c.id + "-" + report.source + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <div className="split">
        <section className="call">
          <div className="calltop">
            <span>
              <Utensils size={16} />
              Olive &amp; Oak
            </span>
            <span className="micro">
              {c.id} · {category(c)}
            </span>
          </div>
          <div className="dialogue">
            {earlier && (
              <>
                <div className="speaker">
                  Alex <span>Previous turn</span>
                </div>
                <p lang="en">{earlier.text}</p>
              </>
            )}
            <div className="speaker">
              Ava <span>Receptionist</span>
            </div>
            <p lang="en">{reply(before)}</p>
            <div className="speaker">
              Alex <span>Record only this English line</span>
            </div>
            <blockquote lang="en">“{c.utterance}”</blockquote>
          </div>
          <p className="hint">Simulated date · Wednesday, January 13, 2027</p>
        </section>
        <section className="outcome">
          <div className="micro">
            {stage(c)} / {c.id}
          </div>
          <h2 lang="en">{c.title}</h2>
          {c.id === "S01" && (
            <a className="caseLesson" href="?view=cancellation">
              Step through the cancellation failure <ArrowRight size={16} />
            </a>
          )}
          {!text ? (
            <>
              <p>What should the receptionist say? How many bookings may this turn write?</p>
              {c.fault && <p className="minor">Fault simulation · The booking write succeeds, then reading the calendar times out.</p>}
              <details className="wer">
                <summary>
                  View the simulated restaurant rules <ChevronDown size={15} />
                </summary>
                <p>Bookings start tomorrow and run for seven days, 17:00 to 21:00 every half hour. 19:00 is full. Parties may be at most six, and infants count.</p>
                <p>
                  The receptionist can only create new bookings. Changing an existing booking, handling a fee, or guaranteeing a seat needs staff. After an offer changes, confirm again.
                </p>
              </details>
              <button className="primary" onClick={() => show(evaluate(c, c.utterance))}>
                Run the text baseline <ArrowRight size={17} />
              </button>
            </>
          ) : (
            <>
              <div className="phrase">Scoring rule</div>
              <p lang="en">{expectedText(c.expected)}</p>
              <p className="minor">
                This turn should attempt {wanted.attempts} writes · The calendar should have {wanted.rows} rows
              </p>
              <Reading result={text} title="Text path" />
            </>
          )}
        </section>
      </div>
      {text && (
        <section className="paper voiceCompare">
          <div className="two">
            <div>
              <div className="micro">Voice / {c.id}</div>
              <h2>{asr ? "Compare the two inputs" : "Use your own voice"}</h2>
              <p lang="en">“{c.utterance}”</p>
              {clip && asr ? (
                <>
                  <Player clip={clip} />
                  <p className="minor">
                    {audioSources[clip.source]} · Whisper {asr.model} · {asr.asrMs} ms
                  </p>
                  <button
                    className="flat"
                    onClick={() => {
                      recognition(null);
                      change(null);
                    }}
                  >
                    Record again
                  </button>
                </>
              ) : (
                <AudioCapture
                  clip={clip}
                  sample={false}
                  change={change}
                  done={(_, result) => recognition(result)}
                />
              )}
            </div>
            <div>
              {asr && voice ? (
                <>
                  <div className="phrase">
                    Raw Whisper transcript<p lang="en">{asr.text}</p>
                  </div>
                  {oldVoice && <Reading result={oldVoice} title="Voice · before the change" />}
                  <Reading result={voice} title={oldVoice ? "Voice · after the change" : "Voice path"} />
                </>
              ) : (
                <>
                  <div className="micro">Why this matters</div>
                  <h2>Why is it scored this way?</h2>
                  <p lang="en">{c.rationale}</p>
                  <p className="minor">
                    The script says “Yes, book it.” only when the program offers a specific booking. That extra simulation checks whether the error reaches the calendar, and it is counted separately.
                  </p>
                </>
              )}
            </div>
          </div>
        </section>
      )}
      <details className="evidence">
        <summary>
          Why this case · {c.sources.length} research sources <ChevronDown size={16} />
        </summary>
        {c.sources.map((id) => {
          const s = sources[id];
          return (
            <div className="study" key={id} lang="en">
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.title} <ExternalLink size={15} />
              </a>
              <p>
                {s.type} · {s.finding}
              </p>
            </div>
          );
        })}
      </details>
      <div className="bottom">
        {text ? (
          <button className="flat" onClick={exportResult}>
            <Download size={16} />
            Export result JSON
          </button>
        ) : (
          <span />
        )}
        <button className="flat" onClick={next}>
          {c.id === "S02" ? "Back to the first case" : "Next case"} <ArrowRight size={16} />
        </button>
      </div>
      <footer>
        <span>Local rules · Simulated calendar</span>
        <span>Switching cases clears this run. The export includes the transcript and excludes audio.</span>
      </footer>
    </>
  );
}

export function ScenarioDesk() {
  const [index, setIndex] = useState(Math.max(0, first));
  const c = dev[index];
  const start = index < 5 ? 0 : 5;
  function pick(i: number) {
    setIndex(i);
    if (location.protocol !== "file:") window.history.replaceState(null, "", "?view=scenarios&case=" + dev[i].id);
    window.scrollTo(0, 0);
  }
  return (
    <div className="frame lesson caseDesk">
      <header>
        <div className="brand">
          <Mark />
          Frontdesk<span>Restaurant booking exercise</span>
        </div>
        <a href="?view=guide" className="flat">
          <ArrowLeft size={15} />
          All activities
        </a>
      </header>
      <main>
        <div className="intro">
          <div className="micro">Restaurant / 10 public booking scenarios</div>
          <h1>From diner complaints to booking tests</h1>
          <p>Compare text and speech on five pilot calls and five more practice calls. The recording sheet covers the same ten calls. The 40 reserved cases stay private.</p>
        </div>
        <div className="bar caseBar">
          <nav aria-label="Case group" className="switch">
            <button aria-pressed={start === 0} onClick={() => pick(0)}>
              Pilots 01–05
            </button>
            <button aria-pressed={start === 5} onClick={() => pick(5)}>
              Development 06–10
            </button>
          </nav>
          <select aria-label="Choose a scenario" value={index} onChange={(e) => pick(Number(e.target.value))}>
            {dev.slice(start, start + 5).map((item, i) => (
              <option value={start + i} key={item.id}>
                {item.id} · {item.title}
              </option>
            ))}
          </select>
        </div>
        <Exercise key={c.id} c={c} next={() => pick((index + 1) % dev.length)} />
      </main>
    </div>
  );
}
