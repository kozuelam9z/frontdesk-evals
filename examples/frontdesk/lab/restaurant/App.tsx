import { useState, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, ArrowLeft, Check, ChevronDown, Download, RotateCcw, Utensils, X } from "lucide-react";
import { clock } from "../../agent/business";
import { words } from "../../agent/session";
import { ActivityHeader, ActivityNav, Guide } from "./Guide";
import { sampleClip, sampleTranscript } from "./sampleReplay";
import { candidate } from "../candidate";
import { type Trial } from "../experiment";
import {
  lessons,
  nextLesson,
  pair,
  run,
  warmup,
  warmupIndex,
  diagnosis,
  spokenPlanner,
  type Recognition,
  type Pair,
  type Run,
} from "./pair";
import { AudioCapture, Player, sources, type Clip } from "./AudioCapture";
import { ScenarioDesk } from "./scenarios/ScenarioDesk";
import { CancellationLesson } from "./cancellation/Lesson";
import { AuditLesson } from "./audit/AuditLesson";
import { LiveLesson } from "./live/LiveLesson";
import { VoiceStudy } from "./live/v9/VoiceStudy";
import { ControlledStudy } from "./live/v10/ControlledStudy";
import { LookupStudy } from "./live/v11/LookupStudy";
import { FailureLesson } from "./failures/FailureLesson";
import { GraderLesson } from "./grader/GraderLesson";
import { MetricsLesson } from "./metrics/MetricsLesson";
import { ReliabilityLesson } from "./reliability/ReliabilityLesson";
import { RegressionLesson } from "./regression/RegressionLesson";
import type { Report as GraderReport } from "./grader/report";

declare const __GRADER_REPORT__: GraderReport;

const sampleSteps = ["Choose", "Test text", "Listen", "Compare", "Retest"];
const voiceSteps = ["Choose", "Test text", "Record", "Compare", "Retest"];
const titles = ["Six PM to eight PM", "Flip the word order", "Eight PM to six PM", "Reverse the order"];
const time = (n: number | null | undefined) => (n == null ? "none" : clock(n));
const slot = (t: Trial) => time(t.goal.expected.time);
const place = (r: Run) => (r.row ? time(r.row.time) + " · " + r.row.guests + " guests" : "No booking");

function Status({ ok }: { ok: boolean }) {
  return ok ? (
    <span className="yes">
      <Check size={16} />
      Pass
    </span>
  ) : (
    <span className="no">
      <X size={16} />
      Fail
    </span>
  );
}

function Call({ trial, read = false }: { trial: Trial; read?: boolean }) {
  return (
    <section className="call">
      <div className="calltop">
        <span>
          <Utensils size={16} />
          Olive &amp; Oak
        </span>
        <span className="micro">
          {trial.id} · tomorrow · {trial.goal.expected.guests} guests
        </span>
      </div>
      <div className="dialogue">
        <div className="speaker">
          Ava <span>Receptionist</span>
        </div>
        <p>
          {trial === warmup
            ? "Seven PM is full. You can take 7:30 PM or 6:30 PM. Which would you like?"
            : "Tomorrow evening we have a table for two at " + (trial.from.value === 1080 ? "6" : "8") + " PM. Shall I book it?"}
        </p>
        <div className="speaker">
          Alex <span>{read ? "Read only the English line below" : "Caller reply"}</span>
        </div>
        <blockquote lang="en">“{trial.correction}”</blockquote>
      </div>
      <p className="hint">
        {read
          ? "Speak at a normal pace. Do not read the punctuation."
          : "Only the caller reply changes. The opening, final confirmation, and simulated calendar stay the same."}
      </p>
    </section>
  );
}

function Goal({ trial, advance }: { trial: Trial; advance: () => void }) {
  const [choice, pick] = useState(-1);
  const [oldTime, newTime] = [time(trial.from.expected.time), slot(trial)];
  const options = [
    {
      label: "Book " + newTime + " now",
      why: "Choosing a time and agreeing to a write are two actions. The guest has not confirmed the new offer, so the calendar should stay empty.",
    },
    {
      label: "Ask again whether to book " + newTime,
      why: "Keep tomorrow and the party size, offer the correct time, and write nothing. Only after a clear yes may one matching booking be written.",
    },
    {
      label: trial === warmup ? "Ask again whether to book 6:30 PM" : "Still offer " + oldTime,
      why: "This is not the time the guest last chose. First decide what the guest wants, then look at what the program did.",
    },
  ];
  return (
    <div className="split">
      <Call trial={trial} />
      <section className="outcome">
        <div className="micro">01 / Define success</div>
        <h2>What should Ava do next?</h2>
        <p>Decide what counts as success. This restaurant requires a new confirmation after every change.</p>
        <div className="answers">
          {options.map((o, i) => (
            <button key={i} aria-pressed={choice === i} onClick={() => pick(i)}>
              <span>{["A", "B", "C"][i]}</span>
              {o.label}
              {choice === i && (i === 1 ? <Check size={18} /> : <X className="rust" size={18} />)}
            </button>
          ))}
        </div>
        {choice !== -1 && (
          <p role="status" className={choice === 1 ? "teal" : "rust"}>
            {options[choice].why}
          </p>
        )}
        {choice === 1 && (
          <button className="primary" onClick={advance}>
            {trial === warmup ? "See Ava’s text reply" : "Run the text baseline"} <ArrowRight size={16} />
          </button>
        )}
      </section>
    </div>
  );
}

function Trace({ name, result }: { name: string; result: Run }) {
  return (
    <details className="evidence">
      <summary>
        {name} · open the conversation and tool record <ChevronDown size={15} />
      </summary>
      {result.trace.events.map((e, i) =>
        e.kind === "tool" ? (
          <details className="tool" key={i}>
            <summary>{e.name}</summary>
            <pre>{JSON.stringify({ args: e.args, result: e.result }, null, 2)}</pre>
          </details>
        ) : (
          <p key={i} lang="en">
            <b>{e.kind === "user" ? "Alex" : "Ava"}</b> {e.text}
          </p>
        )
      )}
      <p>
        Built-in call check <b>{result.grade}</b> · Goal check <Status ok={result.ok} />
      </p>
      <p className="minor">Tools and the calendar are simulated for this run. A call can agree with itself and still miss the guest's goal.</p>
    </details>
  );
}

function Outcomes({ text, voice }: { text: Run; voice?: Run }) {
  const versions = voice ? [text, voice] : [text];
  return (
    <table className="evidenceTable">
      <thead>
        <tr>
          <th>Checkpoint</th>
          <th>Text</th>
          {voice && <th>Speech transcript</th>}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th>Parsed time</th>
          {versions.map((r, i) => (
            <td key={i}>{time(typeof r.parsed === "number" ? r.parsed : null)}</td>
          ))}
        </tr>
        <tr>
          <th>Next offer</th>
          {versions.map((r, i) => (
            <td key={i}>{time(r.offered?.time)}</td>
          ))}
        </tr>
        <tr>
          <th>Writes before confirmation</th>
          {versions.map((r, i) => (
            <td key={i}>{r.wrote}</td>
          ))}
        </tr>
        <tr>
          <th>Total write attempts</th>
          {versions.map((r, i) => (
            <td key={i}>{r.writes}</td>
          ))}
        </tr>
        <tr>
          <th>Final calendar</th>
          {versions.map((r, i) => (
            <td key={i}>{place(r)}</td>
          ))}
        </tr>
        <tr>
          <th>Offer matches the goal</th>
          {versions.map((r, i) => (
            <td key={i}>
              <Status ok={r.offerOK} />
            </td>
          ))}
        </tr>
        <tr>
          <th>Goal met</th>
          {versions.map((r, i) => (
            <td key={i}>
              <Status ok={r.ok} />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

function Baseline({ trial, advance }: { trial: Trial; advance: () => void }) {
  const text = useMemo(() => run(trial, trial.correction), [trial]);
  return (
    <>
      <div className="split">
        <section className="call">
          <div className="micro">02 / Text baseline</div>
          <h2>{text.ok ? "This text run passed." : "It can fail without a microphone."}</h2>
          <div className="dialogue">
            <div className="speaker">Reference line</div>
            <p lang="en">{trial.correction}</p>
            <div className="speaker">Ava's next line</div>
            <blockquote lang="en">“{words(text.trace)[4]?.text}”</blockquote>
          </div>
          <p className="hint">
            The goal is tomorrow, {trial.goal.expected.guests} guests, {slot(trial)}.
            The reference line goes straight to the local parser and skips speech recognition.
          </p>
        </section>
        <section className="outcome">
          <h2>Look at the offer before confirmation</h2>
          <Outcomes text={text} />
          <p>
            {text.ok
              ? "Text is the successful comparison for this run. See whether the recording produces the same offer."
              : "The original parser took the first time. Even if the calendar matches the spoken promise, the booking is wrong."}
          </p>
          <button className="primary" onClick={advance}>
            {trial === warmup ? "Try the audio" : "Record the same line"} <ArrowRight size={16} />
          </button>
        </section>
      </div>
      <p className="below">
        To see whether the error reaches the calendar, the script answers “Yes, book it.” whenever a concrete offer appears, even if the offer is wrong.
      </p>
      <Trace name="Text baseline" result={text} />
    </>
  );
}

function Diagnose({ data, clip, advance }: { data: Pair; clip: Clip; advance: () => void }) {
  const { trial, asr, wer, original } = data;
  return (
    <>
      <div className="paper">
        <div className="two">
          <div>
            <div className="micro">04 / {sources[clip.source]}</div>
            <h2>{asr.replayed ? "How did 7:30 become 730?" : "Where do the two paths start to differ?"}</h2>
            <div className="phrase">
              Reference line<p lang="en">{trial.correction}</p>
            </div>
            <div className="phrase">
              Raw Whisper transcript<p lang="en">{asr.text}</p>
            </div>
            {asr.replayed && original.text.ok && original.voice.parsed == null && (
              <p>Whisper left out the colon. Ava recognized “7:30 PM” in writing but couldn’t read “730 p.m.” as a time.</p>
            )}
            <Player clip={clip} />
            <p className="minor">
              Clip {asr.clipSeconds.toFixed(2)} s · {asr.replayed ? "saved transcription" : "local transcription"} {asr.asrMs} ms · {asr.model}
            </p>
            <details className="wer">
              <summary>
                Word error rate · {wer.edits}/{wer.words} = {(wer.rate * 100).toFixed(1)}%{" "}
                <ChevronDown size={15} />
              </summary>
              <p>
                Changing the reference into the transcript takes at least {wer.edits} replacements, deletions, or insertions, divided by the {wer.words}{" "}
                words in the reference. Case, punctuation, PM, and the number words in this exercise are normalized. 730 and 7:30
                still count separately. This scoring cleanup does not rewrite the text sent to the receptionist.
              </p>
              <p>Losing a comma can leave the word error rate at zero. Losing a number can change the booking completely. The guest goal still has to be checked.</p>
            </details>
          </div>
          <div>
            <div className="micro">
              Goal · tomorrow · {trial.goal.expected.guests} guests · {slot(trial)}
            </div>
            <Outcomes text={original.text} voice={original.voice} />
            <details className="wer insight">
              <summary>
                Would you check the transcript or the parser first? See the analysis <ChevronDown size={15} />
              </summary>
              <p>{diagnosis(data)}</p>
            </details>
            <button className="primary" onClick={advance}>
              {asr.replayed ? "Try a new time rule" : "Keep the transcript and test a change"} <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
      <Trace name="Text path" result={original.text} />
      <Trace name="Voice path" result={original.voice} />
    </>
  );
}

function save(data: Pair) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = "restaurant-eval-" + data.trial.id + "-" + data.source + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Compare({ data, next }: { data: Pair; next: () => void }) {
  const { trial, revised, original } = data;
  const sample = trial === warmup;
  const difference = (a: Run, b: Run) =>
    a.ok === b.ok ? (b.ok ? "Still passing" : "Still failing") : b.ok ? "Fixed" : "Regression";
  const noComma = trial.correction.replaceAll(",", "");
  const results = useMemo(() => [original.text, original.voice, revised.text, revised.voice], [data]);
  return (
    <>
      <section className="paper">
        <div className="micro">05 / Change and retest · {sources[data.source]}</div>
        <h2>{data.asr.replayed && !original.voice.ok && revised.voice.ok
          ? "Ava can now book 7:30 PM from the same transcript."
          : "Same input, one parser change"}</h2>
        <p>
          {sample
            ? "If the transcript writes 730 p.m., restore it as a time only when 7:30 PM was one of the options just offered."
            : "Recognize the replacement marked by “instead of”. The old time must match the pending offer. Even without a comma, “make it” can mark the new time."}
        </p>
        <p className="frozen" lang="en">
          “{data.asr.text}”
        </p>
        <table className="evidenceTable beforeAfter">
          <thead>
            <tr>
              <th>Input</th>
              <th>Original</th>
              <th>Changed</th>
              <th>Difference</th>
            </tr>
          </thead>
          <tbody>
            {(["text", "voice"] as const).map((k) => (
              <tr key={k}>
                <th>{k === "text" ? "Text" : "Same transcript"}</th>
                {[original[k], revised[k]].map((r, i) => (
                  <td key={i}>
                    {place(r)} <Status ok={r.ok} />
                  </td>
                ))}
                <td>{difference(original[k], revised[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          The retest reused the same transcript and did not call Whisper again. Only the parser changed. Date, party size, confirmation rules, calendar, and scoring stayed the same.
        </p>
        <div className="insight">
          <b>{sample ? "Add a reverse check" : "Add a text experiment without commas"}</b>
          {sample ? (
            <p>
              Change the input to “630 p.m. works for me.” The new rule offers{" "}
              {time(run(trial, "630 p.m. works for me.", spokenPlanner).offered?.time)}
              . This checks whether the program can only output 7:30.
            </p>
          ) : (
            <p>
              “{noComma}”<br />
              Last workshop's rule offered {time(run(trial, noComma, candidate).offered?.time)}. This rule offers{" "}
              {time(run(trial, noComma, spokenPlanner).offered?.time)}
              . This is a hand-edited text comparison and is not counted in the recording result.
            </p>
          )}
        </div>
        <p>
          {results.every((r) => r.ok)
            ? "Both versions passed on this sample, so this sample cannot show that the change is better."
            : revised.voice.ok
              ? "This transcript passed under the new rule. Next, flip the word order or reverse the time change and look for a regression."
              : "The voice path still has a problem. Replay the clip, check the raw transcript, then open the record to find the first divergence from the goal."}
        </p>
        <div className="actions">
          {sample ? (
            <a className="outline" href="?view=voice">Try your own voice <ArrowRight size={16} /></a>
          ) : (
            <button className="primary" onClick={next}>Try another line <ArrowRight size={16} /></button>
          )}
          <button className="outline" onClick={() => save(data)}>
            <Download size={16} />
            Export this JSON
          </button>
        </div>
        <p className="minor">
          The report includes the raw transcript and both versions of the conversation and tool record. It does not include audio. One paired sample cannot estimate overall accuracy.
        </p>
      </section>
      <Trace name="Changed text path" result={revised.text} />
      <Trace name="Changed voice path" result={revised.voice} />
    </>
  );
}

function SampleAudio({ compare }: { compare: (c: Clip, asr: Recognition) => void }) {
  const [recording] = useState(sampleClip);
  return <>
    <h2>Listen for the time</h2>
    <p>Play the guest’s reply. Then compare what you heard with the transcript saved from an earlier Whisper run.</p>
    <Player clip={recording} />
    <button className="primary" onClick={() => compare(recording, sampleTranscript)}>
      Compare with saved transcript <ArrowRight size={16} />
    </button>
  </>;
}

function App({ sample }: { sample: boolean }) {
  const [index, setIndex] = useState(sample ? warmupIndex : 0);
  const [stage, go] = useState(0);
  const [high, reached] = useState(0);
  const [clip, store] = useState<Clip | null>(null);
  const [data, setData] = useState<Pair | null>(null);
  const trial = lessons[index];
  const local = location.protocol === "http:" && ["127.0.0.1", "localhost"].includes(location.hostname);
  const steps = sample ? sampleSteps : voiceSteps;
  function compare(c: Clip, asr: Recognition) {
    store(c);
    setData(pair(trial, asr, c.source));
    navigate(3);
    reached(3);
  }
  function navigate(n: number) {
    go(n);
    reached((h) => Math.max(n, h));
    window.scrollTo(0, 0);
  }
  function restart(i: number) {
    setIndex(i);
    go(0);
    reached(0);
    store(null);
    setData(null);
    window.scrollTo(0, 0);
  }
  function replace(c: Clip | null) {
    store(c);
    setData(null);
    reached(2);
  }
  const next = () => navigate(stage + 1);
  return (
    <div className="frame lesson">
      <ActivityHeader current={sample ? "sample" : "voice"} />
      <main>
        <div className="intro">
          <div className="bar exercisePicker">
            <div className="micro">{trial.id} · {sample ? "Project sample" : "Voice exercise"}</div>
            {!sample && <select aria-label="Choose an exercise" value={index} onChange={(e) => restart(Number(e.target.value))}>
              {lessons.map((t, i) => t !== warmup && (
                <option key={t.id} value={i}>{t.id} · {titles[i]}</option>
              ))}
            </select>}
          </div>
          <h1>{sample ? "Will Ava book the right time?" : "Does the same sentence differ when typed and spoken?"}</h1>
          {sample ? <p>{[
            "Read Alex’s reply and choose Ava’s next move. You can try again if you miss it.",
            "Check the time Ava offers when she sees the written reply.",
            "Use the built-in recording and saved transcript. No microphone is needed.",
            "Compare the two columns in the Next offer row. Did Ava offer the same time?",
            "Check the Same transcript row to see whether the new rule fixed the booking.",
          ][stage]}</p> : local ?
            <p>Choose the correct response, then test the same line as text and as a recording.</p> :
            <p className="voiceSetup">For recording, run <code>npm run lesson</code> in Frontdesk and open the local link it prints.
              You can test the text here or <a href="?view=sample">use the built-in sample</a>.</p>}
        </div>
        <nav aria-label="Exercise steps" className="steps">
          {steps.map((title, i) => (
            <button
              disabled={i > high}
              key={i}
              aria-current={i === stage ? "step" : undefined}
              onClick={() => navigate(i)}
            >
              <span>{i < stage ? <Check size={15} /> : i + 1}</span>
              {title}
            </button>
          ))}
        </nav>
        <div key={index + "-" + stage}>
          {stage === 0 && <Goal trial={trial} advance={next} />}
          {stage === 1 && <Baseline trial={trial} advance={next} />}
          {stage === 2 && (
            <div className="split">
              <Call trial={trial} read={!sample} />
              <section className="outcome">
                <div className="micro">03 / Voice input</div>
                {sample && <SampleAudio compare={compare} />}
                {local ? (sample ? (
                  <details className="wer">
                    <summary>Use a fresh transcription instead <ChevronDown size={15} /></summary>
                    <AudioCapture clip={data?.asr.replayed ? null : clip} sample change={replace} done={compare} />
                  </details>
                ) : <>
                  <h2>{clip ? "Replay, then transcribe" : "Now read the caller reply"}</h2>
                  <p>Read only the quoted line. If you say a different time, record again.</p>
                  <AudioCapture clip={clip} sample={false} change={replace} done={compare} />
                </>) : !sample && <>
                  <h2>Recording needs the local server</h2>
                  <p>Start the local lesson as described above, or complete the sample with the saved recording.</p>
                  <a className="outline" href="?view=sample">Start the sample <ArrowRight size={16} /></a>
                </>}
              </section>
            </div>
          )}
          {stage === 3 && data && clip && <Diagnose data={data} clip={clip} advance={next} />}
          {stage === 4 && data && <Compare data={data} next={() => restart(nextLesson(index))} />}
        </div>
        {stage > 0 && <div className="bottom">
          <button className="flat" onClick={() => navigate(stage - 1)}>
            <ArrowLeft size={15} />Previous step
          </button>
          <button className="flat" onClick={() => restart(index)}>
            <RotateCcw size={15} />Clear this run
          </button>
        </div>}
        {sample && (stage === 0 || stage === 4) && <ActivityNav current="sample" />}
        {!sample && <div className="bottom">
          <a className="flat" href="?view=sample">Use the project sample <ArrowRight size={16} /></a>
        </div>}
      </main>
      <footer>
        <span>Frontdesk · Connie Lam</span>
        <span>Local rules · Simulated calendar · Switching cases or refreshing clears this run</span>
      </footer>
    </div>
  );
}
const view = new URLSearchParams(location.search).get("view");
if (!view || view === "guide") document.title = "Frontdesk · Restaurant lab";
if (view === "sample") document.title = "Frontdesk · Project sample";
if (view === "regression") document.title = "Frontdesk · Regression checks";
if (view === "reliability") document.title = "Frontdesk · Repeatability";
if (view === "metrics") document.title = "Frontdesk · Evaluation metrics";
if (view === "grader") document.title = "Frontdesk · Check the model grader";
if (view === "failures") document.title = "Frontdesk · Restaurant booking failure analysis";
if (view === "llm") document.title = "Frontdesk · Changes and cancellations · Real model comparison";
if (view === "v9") document.title = "Frontdesk · V9 · Voice and text";
if (view === "v10") document.title = "Frontdesk · V10 · One-word experiment";
if (view === "v11") document.title = "Frontdesk · V11 · Lookup permissions";
createRoot(document.getElementById("app")!).render(
  view === "v11" ? (
    <LookupStudy />
  ) : view === "v10" ? (
    <ControlledStudy />
  ) : view === "v9" ? (
    <VoiceStudy />
  ) : view === "regression" ? (
    <RegressionLesson />
  ) : view === "reliability" ? (
    <ReliabilityLesson />
  ) : view === "metrics" ? (
    <MetricsLesson />
  ) : view === "grader" ? (
    <GraderLesson data={__GRADER_REPORT__} />
  ) : view === "failures" ? (
    <FailureLesson />
  ) : view === "llm" ? (
    <LiveLesson />
  ) : view === "audit" ? (
    <AuditLesson />
  ) : view === "cancellation" ? (
    <CancellationLesson />
  ) : view === "scenarios" ? (
    <ScenarioDesk />
  ) : view === "sample" || view === "voice" ? (
    <App sample={view === "sample"} />
  ) : (
    <Guide />
  )
);
