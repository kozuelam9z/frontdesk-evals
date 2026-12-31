import { useEffect, useRef, useState } from "react";
import { Check, Mic, Square, Upload } from "lucide-react";
import { recordTurn } from "../../../../ui/voice";
import { Player, recognize, type Clip } from "../../AudioCapture";
import { lines, type Key, type Take } from "./lines";
import { VoiceReview } from "./VoiceReview";
import type { Report } from "./report";

type Status = { locked: boolean; savedAt?: string; clips: Partial<Record<Key, Take>> };
const local = location.protocol === "http:" && ["127.0.0.1", "localhost"].includes(location.hostname);
const replayOnly = new URLSearchParams(location.search).get("replay") === "1";
export function VoiceStudy() {
  const [state, set] = useState<Status>();
  const [results, review] = useState<Report>();
  useEffect(() => {
    if (!state?.locked || !state.savedAt) return;
    const controller = new AbortController();
    let timer: number | undefined;
    async function check() {
      try {
        const r = await fetch("/api/v9/results", {
          headers: { "X-Frontdesk": "v9" },
          signal: controller.signal,
        });
        const data: Report = await r.json();
        if (data.savedAt === state?.savedAt && data.runs?.length) {
          review(data);
          if (data.pairs.length === 20) return;
        }
      } catch {
        if (controller.signal.aborted) return;
      }
      if (!controller.signal.aborted) timer = window.setTimeout(check, 5000);
    }
    void check();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [state?.locked, state?.savedAt]);
  const [audio, keep] = useState<Partial<Record<Key, Clip>>>({});
  const [error, warn] = useState("");
  const [busy, work] = useState("");
  const [current, choose] = useState<Key>();
  const [confirmed, confirm] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const stop = useRef(() => {});
  useEffect(() => {
    if (!local) {
      warn("Recording requires the local server.");
      return;
    }
    const controller = new AbortController();
    const abort = () => {
      controller.abort();
      pending.current?.abort();
    };
    window.addEventListener("pagehide", abort);
    fetch("/api/v9/state", { headers: { "X-Frontdesk": "v9" }, signal: controller.signal })
      .then((r) => r.json())
      .then((data) => {
        if (!data.clips) throw Error();
        set(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) warn("Open the V9 recording server to begin.");
      });
    return () => {
      window.removeEventListener("pagehide", abort);
      abort();
    };
  }, []);
  const count = lines.filter((l) => state?.clips[l.key]).length;
  async function capture(k: Key, file?: File) {
    if (busy || !state || state.locked) return;
    const control = new AbortController();
    pending.current = control;
    choose(k);
    confirm(false);
    warn("");
    try {
      work("Requesting permission…");
      const blob =
        file ??
        (await recordTurn(control.signal, (finish) => {
          stop.current = finish;
          work("Recording");
        }));
      if (control.signal.aborted) return;
      work("Transcribing…");
      const take = (await recognize(blob, control.signal, "/api/v9/" + k + (file ? "/file" : ""))) as Take;
      if (!take.id) throw Error("Please open the local V9 recorder.");
      keep((prev) => ({ ...prev, [k]: { blob, source: file ? "file" : "microphone" } }));
      set({ locked: false, clips: { ...state.clips, [k]: take } });
    } catch (e) {
      if (!control.signal.aborted)
        warn(
          e instanceof DOMException || e instanceof TypeError
            ? "Allow microphone access in Chrome or Safari, or import your own short recording."
            : e instanceof Error
              ? e.message
              : "Recording failed. Please try again."
        );
    } finally {
      pending.current = null;
      work("");
      choose(undefined);
    }
  }
  async function save() {
    if (!state || state.locked || !confirmed || count !== 5 || busy) return;
    work("Saving…");
    warn("");
    try {
      const response = await fetch("/api/v9/freeze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmed,
          ids: Object.fromEntries(lines.map((l) => [l.key, state.clips[l.key]!.id])),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.locked) throw Error(data.error || "Check the local server.");
      set(data);
    } catch (e) {
      warn(e instanceof Error ? e.message : "Unable to save this set.");
    } finally {
      work("");
    }
  }
  return (
    <div className="frame lesson voiceNine" lang="en">
      <header>
        <div className="brand">
          Frontdesk <span>Restaurant lab</span>
        </div>
        {replayOnly ? (
          <a href={local && location.port === "4189" ? "?view=v9" : "http://127.0.0.1:4189/?view=v9"}>
            Five caller lines →
          </a>
        ) : (
          <a href="#replay">Compare calls ↓</a>
        )}
      </header>
      <main>
        {!replayOnly && (
          <>
            <div className="micro">V9 / C2 + C3 · Voice and text · {count} / 5 lines</div>
            <h1>
              {results?.pairs.length === 20
                ? "What did the agent hear?"
                : state?.locked
                  ? "Your five lines are ready."
                  : "One caller, two endings"}
            </h1>
            {state?.locked ? (
              <p role="status" className="voiceSuccess">
                {results?.pairs.length === 20 ? (
                  <>
                    <b>20 matched pairs.</b> Compare the script with Whisper below, then{" "}
                    <a href="#replay">replay the model decisions</a>.
                  </>
                ) : (
                  "Saved on this Mac. Tell the chat you’re ready to run the comparison. No need to record again."
                )}
              </p>
            ) : (
              <p>
                Record each English line once. Speak naturally, then press Stop. The first three lines are
                shared. Record both endings separately. Keep any transcription errors if you read the line
                correctly.
              </p>
            )}
            <p className="minor">
              Whisper runs on this Mac. Audio stays local and is never saved by the server. The confirmed
              transcripts and recording metadata stay in your local study. The two model APIs receive text
              only.
            </p>
            {error && (
              <p role="alert" className="rust">
                {error} {!state && <a href="http://127.0.0.1:4189/?view=v9">Open recorder</a>}
              </p>
            )}
            <div className="voiceLines">
              {lines.map(({ key, title, text }, i) => {
                const take = state?.clips[key],
                  active = current === key,
                  clip = audio[key];
                return (
                  <section className={"paper voiceLine " + (active ? "active" : "")} key={key}>
                    <div className="lineNumber">{take ? <Check size={18} /> : i + 1}</div>
                    <div className="lineCopy">
                      <div className="micro">{title}</div>
                      <blockquote>{text}</blockquote>
                      {take && (
                        <p className="voiceTranscript">
                          <b>Whisper</b> {take.text} <small> · {take.clipSeconds.toFixed(1)}s</small>
                        </p>
                      )}
                      {clip && (
                        <details>
                          <summary>Play my recording</summary>
                          <Player clip={clip} />
                        </details>
                      )}
                    </div>
                    {!state?.locked && (
                      <div className="voiceActions">
                        {active && busy === "Recording" ? (
                          <button className="primary stop" onClick={() => stop.current()}>
                            <Square size={14} />
                            Stop
                          </button>
                        ) : (
                          <button
                            className={take ? "flat" : "primary"}
                            disabled={!!busy || !state}
                            onClick={() => capture(key)}
                            aria-label={(take ? "Re-record " : "Record ") + title}
                          >
                            <Mic size={15} />
                            {active ? busy : take ? "Re-record" : "Record"}
                          </button>
                        )}
                        {!active && (
                          <label>
                            <Upload size={13} /> Import
                            <input
                              hidden
                              disabled={!!busy || !state}
                              type="file"
                              accept="audio/*"
                              aria-label={"Import " + title}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = "";
                                if (f) void capture(key, f);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
            {!state?.locked && (
              <section className="paper voiceSave">
                <label>
                  <input
                    type="checkbox"
                    disabled={!!busy || count !== 5}
                    checked={confirmed}
                    onChange={(e) => confirm(e.target.checked)}
                  />{" "}
                  I spoke all five lines as written. Use the unedited transcripts for the comparison.
                </label>
                <button className="primary" disabled={!confirmed || !!busy || count !== 5} onClick={save}>
                  Save five lines
                </button>
                <p className="minor">
                  Recording and saving are free. Saving locks these takes for the experiment. This page
                  never starts paid requests.
                </p>
              </section>
            )}
          </>
        )}
        <VoiceReview clips={results ? (state?.clips ?? {}) : {}} live={results} />
      </main>
    </div>
  );
}
