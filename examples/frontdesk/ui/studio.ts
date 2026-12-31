import { useEffect, useState, useRef } from "react";
import {
  apply,
  context,
  finished,
  plan,
  start,
  words,
  type Decision,
  type Session,
} from "../agent/session";
import { anchor, demoScript } from "../eval/cases";
import { browserListen, recordTurn, speak, wait, post, playClip, silence } from "./voice";

export type Mode = "idle" | "voice" | "replay" | "typing";
export const stamp = (ms: number) =>
  [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map((x) => String(x).padStart(2, "0")).join(":");
export function useStudio() {
  const [s, set] = useState(() => start("restaurant"));
  const [mode, change] = useState<Mode>("idle"),
    [status, statusIs] = useState(""),
    [note, notify] = useState("");
  const [live, model] = useState(false),
    [sound, audio] = useState(true);
  const [example, isExample] = useState(false);
  const [partial, hear] = useState(""),
    [elapsed, timer] = useState(0);
  const [config, configure] = useState({ enabled: false, model: "gpt-5.4-mini" });
  const controller = useRef(new AbortController()),
    enabled = useRef(true);
  const micEnd = useRef<(() => void) | undefined>(undefined);
  const begin = useRef(0);
  const active = mode !== "idle";
  const now = () => (begin.current ? Math.round(performance.now() - begin.current) : 0);
  useEffect(() => {
    if (/^https?:$/.test(location.protocol) && ["127.0.0.1", "localhost"].includes(location.hostname)) {
      fetch("/api/config")
        .then((r) => r.json())
        .then((v) => {
          if (typeof v.enabled === "boolean") configure(v);
        })
        .catch(() => {});
    }
    return () => controller.current.abort();
  }, []);
  useEffect(() => {
    if (!active && (!begin.current || finished(s) || !s.decisions.length)) return;
    const h = setInterval(() => timer(now()), 300);
    return () => clearInterval(h);
  }, [active, s]);
  function stop() {
    controller.current.abort();
    micEnd.current = undefined;
    change("idle");
    hear("");
    statusIs("");
    notify("");
    timer(now());
  }
  function reset(b = s.business) {
    stop();
    isExample(false);
    begin.current = 0;
    timer(0);
    set(start(b));
  }
  function toggleSound() {
    enabled.current = !enabled.current;
    audio(enabled.current);
    if (!enabled.current) silence();
  }
  function switchModel(online: boolean) {
    if (live !== online) {
      model(online);
      reset();
    }
  }
  async function run(kind: Mode, work: (signal: AbortSignal) => Promise<void>) {
    stop();
    const task = (controller.current = new AbortController());
    if (!begin.current) begin.current = performance.now();
    change(kind);
    try {
      await work(task.signal);
    } catch (e) {
      if (!task.signal.aborted) notify(e instanceof Error ? e.message : "Please try again.");
    } finally {
      if (!task.signal.aborted) {
        timer(now());
        change("idle");
        statusIs("");
        hear("");
        micEnd.current = undefined;
      }
    }
  }
  async function update(curr: Session, input: string, signal: AbortSignal, local = false) {
    statusIs("Thinking");
    hear(input);
    const d: Decision =
      live && !local
        ? await post("/api/plan", JSON.stringify({ ctx: context(curr), text: input }), signal)
        : plan(curr, input);
    signal.throwIfAborted();
    const next = apply(curr, d, now());
    set(next);
    hear("");
    return next;
  }
  function send(text: string) {
    if (!text.trim() || finished(s) || active) return;
    run("typing", async (signal) => {
      await update(s, text, signal);
    });
  }
  async function playLine(text: string, guest: boolean, signal: AbortSignal, example = false) {
    statusIs(guest ? "Caller speaking" : "Ava speaking");
    const clip = enabled.current && example && (await playClip(text, signal));
    const voiced = clip || (enabled.current && (await speak(text, signal, guest)));
    if (example) await wait(voiced ? 240 : guest ? 850 : 1250, signal);
    return voiced;
  }
  function sample(instant = false) {
    isExample(true);
    const scene = start(s.business, anchor);
    set(scene);
    begin.current = performance.now();
    timer(0);
    run("replay", async (signal) => {
      let curr = scene;
      if (!instant) await playLine(words(curr)[0].text, false, signal, true);
      for (const text of demoScript(s.business)) {
        signal.throwIfAborted();
        if (!instant) {
          hear(text);
          await playLine(text, true, signal, true);
        }
        curr = await update(curr, text, signal, true);
        if (!instant) await playLine(words(curr).at(-1)!.text, false, signal, true);
      }
    });
  }
  function voice() {
    if (active || finished(s)) return;
    run("voice", async (signal) => {
      let curr = s;
      while (!finished(curr)) {
        await playLine(words(curr).at(-1)!.text, false, signal);
        await wait(170, signal);
        statusIs("Listening");
        hear("");
        let text: string;
        if (live) {
          const blob = await recordTurn(signal, (stop) => {
            micEnd.current = stop;
            statusIs("Recording");
          });
          micEnd.current = undefined;
          statusIs("Transcribing");
          text = (await post("/api/transcribe", blob, signal, blob.type)).text;
        } else text = await browserListen(signal, hear);
        signal.throwIfAborted();
        curr = await update(curr, text, signal);
      }
      await playLine(words(curr).at(-1)!.text, false, signal);
    });
  }
  function end() {
    stop();
    if (!finished(s) && s.decisions.length) set({ ...s, phase: "ended", pending: undefined });
    else if (!s.decisions.length) reset();
  }
  return {
    s,
    active,
    example,
    mode,
    status,
    note,
    live,
    sound,
    partial,
    elapsed,
    config,
    toggleSound,
    switchModel,
    stop,
    reset,
    send,
    sample,
    voice,
    end,
    done: () => micEnd.current?.(),
    dismiss: () => notify(""),
  };
}
export type Studio = ReturnType<typeof useStudio>;
