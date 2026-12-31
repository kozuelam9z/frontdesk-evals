import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  Activity,
  AudioLines,
  BookOpen,
  CalendarDays,
  CalendarCheck2,
  ChevronDown,
  Check,
  Clock3,
  FlaskConical,
  FastForward,
  Mic,
  Phone,
  PhoneOff,
  Play,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Square,
  UserRound,
  UsersRound,
  Volume2,
  VolumeX,
  Stethoscope,
} from "lucide-react";
import { businesses, caller, clock, dayName, industries, services, type Business } from "../agent/business";
import { finished, type Session } from "../agent/session";
import { inject } from "../eval/cases";
import { Mark, Illustration, Orb } from "./Art";
import { Dialog, Inspector, phaseLabel, type Tab } from "./Inspector";
import { Evaluations } from "./Evaluations";
import { useStudio, stamp, type Studio } from "./studio";

function Guide({ close }: { close: () => void }) {
  return (
    <Dialog title="How to watch this demo" close={close}>
      <div className="guide">
        <h3>1. Play one sample call</h3>
        <p>
          Leave Restaurant selected and press Play the sample call. Ava and a pretend guest will book a
          table. You can skip the audio if you want.
        </p>
        <h3>2. Read what happened</h3>
        <p>
          The right side shows the conversation. 7 PM is full, so the guest takes 7:30. Ava waits for a
          clear yes before she books.
        </p>
        <h3>3. Check the booking</h3>
        <p>
          Open Did it book? Then press Pretend the calendar lost this booking. The conversation still sounds
          fine, but the calendar no longer has the table.
        </p>
        <h3>Optional extras</h3>
        <p>
          Talk to Ava uses your microphone. Hair salon and Clinic are the same idea in other businesses. All
          test calls is a longer list of prepared examples.
        </p>
        <div className="privacy">
          This is a fictional demo. Nothing is booked in a real restaurant, salon, or clinic. Do not enter
          real names, phone numbers, or medical details.
        </div>
      </div>
    </Dialog>
  );
}
function Model({ studio, close }: { studio: Studio; close: () => void }) {
  return (
    <Dialog title="How Ava listens" close={close}>
      <p>
        The sample call always uses Simple mode, so anyone can watch it without an account. Switching modes
        starts the call over.
      </p>
      {[false, true].map((online) => (
        <button
          key={String(online)}
          className={"choice " + (studio.live === online ? "selected" : "")}
          disabled={online && !studio.config.enabled}
          onClick={() => {
            studio.switchModel(online);
            close();
          }}
        >
          <span>
            <b>{online ? "OpenAI" : "Simple mode"}</b>
            <p>
              {online
                ? "A live model listens to each turn. This uses a paid API."
                : "The demo understands typed or spoken English with built-in rules."}
            </p>
          </span>
          {studio.live === online && <Check />}
        </button>
      ))}
      {!studio.config.enabled && (
        <div className="privacy">
          OpenAI is optional. This demo works without it. The sample call and the booking checks do not need
          an account.
        </div>
      )}
      <p className="small">Use fictional information only. Sample voices are generated, not real people.</p>
    </Dialog>
  );
}
function Cards({ choose, b }: { choose: (b: Business) => void; b: Business }) {
  return (
    <div className="cards" role="group" aria-label="Choose a business">
      {industries.map((k) => (
        <button
          key={k}
          aria-pressed={b === k}
          className={"panel business " + k + (b === k ? " picked" : "")}
          onClick={() => choose(k)}
        >
          <div className="picture">
            <Illustration kind={k} />
          </div>
          <div className="biz">
            <b>{businesses[k].title}</b>
            <span>{businesses[k].name}</span>
          </div>
          <div className="radio">{b === k && <Check />}</div>
        </button>
      ))}
    </div>
  );
}
function Console({
  studio,
  showTranscript,
  reset,
  showChecks,
}: {
  studio: Studio;
  showTranscript: () => void;
  reset: () => void;
  showChecks: () => void;
}) {
  const { s, mode, status, sound, toggleSound, elapsed, active } = studio,
    b = businesses[s.business];
  const complete = finished(s) && !active;
  const statusText = active
    ? status || "Starting"
    : complete
      ? "Call ended"
      : s.decisions.length
        ? "In progress"
        : "Ready";
  return (
    <section className="panel console">
      <div className="ctop">
        <div className="inline">
          <span className={"status " + (complete ? "off" : active ? "busy" : "")}>
            <i />
            {statusText}
          </span>
          <time>{stamp(elapsed)}</time>
        </div>
        <div className="inline">
          <button
            className="icon"
            onClick={toggleSound}
            title={sound ? "Mute voice" : "Enable voice"}
            aria-label={sound ? "Mute voice" : "Enable voice"}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button className="icon" onClick={reset} title="Reset call" aria-label="Reset call">
            <RotateCcw />
          </button>
        </div>
      </div>
      <div className="center">
        <Orb active={active} />
        <h2>Ava</h2>
        <p>AI receptionist at {b.name}</p>
      </div>
      <div className="controls">
        {mode === "replay" ? (
          <>
            <button className="secondary" onClick={studio.end}>
              <Square />
              Stop
            </button>
            <button className="primary" onClick={() => studio.sample(true)}>
              <FastForward />
              Skip to result
            </button>
          </>
        ) : active ? (
          <>
            {status === "Recording" && (
              <button className="secondary" onClick={studio.done}>
                <Mic />
                Done speaking
              </button>
            )}
            <button className="danger" onClick={studio.end}>
              <PhoneOff />
              End call
            </button>
          </>
        ) : complete ? (
          <>
            <button className="primary" onClick={showChecks}>
              <FlaskConical />
              Check the booking
            </button>
            <button className="secondary" onClick={reset}>
              <RotateCcw />
              New call
            </button>
          </>
        ) : (
          <>
            {s.decisions.length ? (
              <button
                className="primary"
                onClick={() => {
                  showTranscript();
                  studio.voice();
                }}
              >
                <Phone />
                Use voice
              </button>
            ) : (
              <button
                className="primary"
                onClick={() => {
                  showTranscript();
                  studio.sample();
                }}
              >
                <Play />
                Play the sample call
              </button>
            )}
            {s.decisions.length ? (
              <button className="secondary" onClick={studio.end}>
                <PhoneOff />
                End call
              </button>
            ) : (
              <button
                className="secondary"
                onClick={() => {
                  showTranscript();
                  studio.voice();
                }}
              >
                <Mic />
                Talk to Ava
              </button>
            )}
          </>
        )}
      </div>
      <div className="audiohint">
        {studio.example ? (
          "Sample call · No real booking"
        ) : s.business === "clinic" ? (
          "Fictional patient · Demo code 4821"
        ) : mode === "voice" ? (
          "English (US) · Speak after Ava finishes"
        ) : complete ? (
          "Practice call · No real booking"
        ) : (
          <>
            <Mic />
            English (US) <span>·</span> {studio.live ? "OpenAI" : "Microphone"}
          </>
        )}
      </div>
    </section>
  );
}
function Booking({ s, injected }: { s: Session; injected: boolean }) {
  const b = s.business,
    d = s.draft,
    record = s.calendar[0],
    unverified = s.phase === "review";
  const cols = [
    { icon: UserRound, name: "Caller", value: caller },
    {
      icon: b === "restaurant" ? UsersRound : b === "salon" ? Scissors : Stethoscope,
      name: b === "restaurant" ? "Party size" : "Service",
      value:
        b === "restaurant"
          ? d.guests
            ? d.guests + " guests"
            : null
          : d.service
            ? services[d.service]
            : null,
    },
    {
      icon: CalendarDays,
      name: "Date",
      value: d.day && d.day > 0 && d.day <= 7 ? dayName(s.base, d.day, true) : null,
    },
    { icon: Clock3, name: "Time", value: d.time != null ? clock(d.time) : null },
  ];
  if (b === "salon")
    cols.splice(2, 0, {
      icon: UserRound,
      name: "Stylist",
      value: record?.providerName || s.pending?.providerName || d.stylist || null,
    });
  return (
    <section className="panel booking">
      <div className="bookhead">
        <h3>Booking details</h3>
        <span className={"status " + (injected ? "faulty" : unverified ? "warning" : record ? "" : "off")}>
          <i />
          {injected ? "Calendar is empty" : s.decisions.length ? phaseLabel[s.phase] : "Waiting for a call"}
        </span>
      </div>
      <div className="fields">
        {cols.map((f) => (
          <div key={f.name}>
            <f.icon />
            <div>
              <span>{f.name}</span>
              <b>{f.value || "—"}</b>
            </div>
          </div>
        ))}
      </div>
      {record && !unverified && (
        <div className="receipt">
          <CalendarCheck2 />
          Saved to the demo calendar <code>{record.id}</code>
        </div>
      )}
    </section>
  );
}
function App() {
  const studio = useStudio(),
    s = studio.s;
  const [tab, select] = useState<Tab>("Transcript"),
    [page, nav] = useState("studio");
  const [fault, setFault] = useState(false),
    [modal, open] = useState(""),
    [key, next] = useState(0);
  const displayed = fault ? inject(s, "lost_row") : s;
  function reset(b = s.business) {
    setFault(false);
    studio.reset(b);
    select("Transcript");
    next((x) => x + 1);
  }
  function navigate(target: string) {
    if (page === target) return;
    if (studio.active) studio.end();
    nav(target);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const f = () => {
      if (studio.active) studio.stop();
    };
    window.addEventListener("pagehide", f);
    return () => window.removeEventListener("pagehide", f);
  });
  const close = () => open("");
  return (
    <>
      <header>
        <div className="bar">
          <button className="brand" onClick={() => navigate("studio")}>
            <Mark />
            Frontdesk
            <span>Connie Lam</span>
          </button>
          <nav aria-label="App">
            <button className={page === "studio" ? "selected" : ""} onClick={() => navigate("studio")}>
              <AudioLines />
              Try a call
            </button>
            <button className={page === "eval" ? "selected" : ""} onClick={() => navigate("eval")}>
              <FlaskConical />
              All test calls
            </button>
          </nav>
          <div className="help">
            <button onClick={() => open("guide")} aria-label="How to watch">
              <BookOpen />
              <span>How to watch</span>
            </button>
            <div className="me" title="Connie Lam">
              CL
            </div>
          </div>
        </div>
      </header>
      {page === "studio" ? (
        <main>
          <section className="intro">
            <div className="tiny">A booking demo for visitors</div>
            <div className="title">
              <h1>Can you trust what the receptionist just said?</h1>
              <button className="settings" onClick={() => open("model")} disabled={studio.active}>
                <SlidersHorizontal />
                {studio.live ? "OpenAI" : "Simple mode"}
                <ChevronDown />
              </button>
            </div>
            <p>
              Play one sample call. Then check whether the booking is really on the calendar. If Ava says
              “you’re booked,” that sentence alone is not enough.
            </p>
            <ol className="watchsteps">
              <li>Play the sample call</li>
              <li>Read what was said</li>
              <li>Check the booking</li>
            </ol>
          </section>
          <Cards
            b={s.business}
            choose={(b) => {
              if (s.business !== b) reset(b);
            }}
          />
          <div className="work">
            <Console
              studio={studio}
              showTranscript={() => select("Transcript")}
              reset={() => reset()}
              showChecks={() => select("Checks")}
            />
            <Inspector
              key={key}
              s={displayed}
              tab={tab}
              select={select}
              studio={studio}
              injected={fault}
              onInject={() => setFault((x) => !x)}
            />
          </div>
          <Booking s={displayed} injected={fault} />
          <p className="caption">
            <Activity />
            {businesses[s.business].help}
          </p>
        </main>
      ) : (
        <Evaluations />
      )}
      <footer>
        <span>Built by Connie Lam</span>
        <span>Fictional demo · No real bookings</span>
      </footer>
      {modal === "guide" && <Guide close={close} />}
      {modal === "model" && <Model studio={studio} close={close} />}
    </>
  );
}
createRoot(document.getElementById("app")!).render(<App />);
