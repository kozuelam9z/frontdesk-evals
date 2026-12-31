import { useEffect, useRef, useState } from "react";
import { Headphones, Mic, Square, Upload, X } from "lucide-react";
import { recordTurn } from "../../ui/voice";
import { type Recognition, type Source } from "./pair";

export type Clip = { blob: Blob; source: Source };
export const sources = { microphone: "Microphone recording", file: "Imported recording", synthetic: "Project synthetic sample" };

export function Player({ clip }: { clip: Clip }) {
  const [uri, set] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(clip.blob);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [clip]);
  return (
    <div className="player">
      <strong>
        <Headphones size={16} /> {sources[clip.source]}
      </strong>
      {uri && <audio aria-label="Replay this recording" src={uri} controls />}
    </div>
  );
}

export async function recognize(blob: Blob, signal: AbortSignal, route = "/api/transcribe"): Promise<Recognition> {
  if (!blob.size || blob.size > 8 * 1024 * 1024) throw Error("Use a short recording no larger than 8 MB.");
  // The browser decodes the container. Only 16 kHz mono samples go to loopback.
  const decoder = new OfflineAudioContext(1, 16000, 16000);
  const audio = await decoder.decodeAudioData(await blob.arrayBuffer()).catch(() => {
    throw Error("The browser could not decode this file. Record again as WAV, MP3, WebM, or M4A.");
  });
  if (audio.duration < 0.25 || audio.duration > 20)
    throw Error("This exercise needs one sentence. Use a recording between 0.25 and 20 seconds.");
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const data = audio.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += data[i] / audio.numberOfChannels;
  }
  const response = await fetch(route, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: mono.buffer,
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
  });
  const data = await response.json();
  if (!response.ok || !data.text?.trim()) throw Error(data.error || "The local service did not return a usable transcript.");
  return data;
}

export function AudioCapture({
  clip,
  sample,
  change,
  done,
}: {
  clip: Clip | null;
  sample: boolean;
  change: (c: Clip | null) => void;
  done: (c: Clip, asr: Recognition) => void;
}) {
  const task = useRef<AbortController | null>(null);
  const stop = useRef<() => void>(() => {});
  const file = useRef<HTMLInputElement>(null);
  const [checked, check] = useState(false);
  const [status, setStatus] = useState<"idle" | "permission" | "recording" | "loading" | "processing">(
    "idle"
  );
  const [error, warn] = useState("");
  const [seconds, tick] = useState(0);
  const canRecord = !!navigator.mediaDevices?.getUserMedia && !!window.MediaRecorder;
  useEffect(() => {
    const cancel = () => task.current?.abort();
    window.addEventListener("pagehide", cancel);
    return () => {
      cancel();
      window.removeEventListener("pagehide", cancel);
    };
  }, []);
  useEffect(() => {
    if (status !== "recording") return;
    tick(0);
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);
  function choose(c: Clip | null) {
    warn("");
    check(false);
    change(c);
  }
  async function perform(kind: "mic" | "sample" | "asr") {
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    warn("");
    try {
      if (kind === "mic") {
        setStatus("permission");
        const blob = await recordTurn(signal, (finish) => {
          stop.current = finish;
          setStatus("recording");
        });
        if (!signal.aborted) choose({ blob, source: "microphone" });
      } else if (kind === "sample") {
        setStatus("loading");
        const response = await fetch("/sample.mp3", { signal });
        if (!response.ok) throw Error("The sample did not load. Confirm that the exercise server is running.");
        const blob = await response.blob();
        if (!signal.aborted) choose({ blob, source: "synthetic" });
      } else if (clip) {
        setStatus("processing");
        const result = await recognize(clip.blob, signal);
        if (!signal.aborted) done(clip, result);
      }
    } catch (e) {
      if (signal.aborted) return;
      if (kind === "mic") warn("The microphone is unavailable. Open the local address in Chrome and allow recording, or import an existing clip.");
      else if (e instanceof TypeError || e instanceof DOMException)
        warn("Local transcription did not finish. Confirm that the exercise server is running, then try again.");
      else warn(e instanceof Error ? e.message : "Try again.");
    } finally {
      if (task.current === controller) {
        task.current = null;
        setStatus("idle");
      }
    }
  }
  return (
    <div className="capture">
      {clip && <Player clip={clip} />}
      {status === "idle" && !clip && (
        <>
          <div className="actions">
            {sample && (
              <button className="primary" onClick={() => perform("sample")}>
                <Headphones size={17} />
                Load the synthetic sample
              </button>
            )}
            {canRecord && (
              <button className={sample ? "outline" : "primary"} onClick={() => perform("mic")}>
                <Mic size={17} />
                Start recording
              </button>
            )}
            <button className="outline" onClick={() => file.current?.click()}>
              <Upload size={16} />
              Import a recording
            </button>
            <input
              type="file"
              accept="audio/*,.m4a,.webm"
              aria-label="Choose a recording"
              hidden
              ref={file}
              onChange={(e) => {
                const blob = e.target.files?.[0];
                if (blob) choose({ blob, source: "file" });
                e.target.value = "";
              }}
            />
          </div>
          {!canRecord && <p>This browser did not expose a microphone. Import a recording, or reopen this address in Chrome.</p>}
          <p className="minor">
            Permission is requested only after you start recording. Stop when you finish, up to 15 seconds. You can also import audio up to 20 seconds.
          </p>
        </>
      )}
      {status === "idle" && clip && (
        <>
          {clip.source !== "synthetic" && (
            <label className="checkline">
              <input type="checkbox" checked={checked} onChange={(e) => check(e.target.checked)} />
              I replayed the clip. The recording says the same line as the reference.
            </label>
          )}
          <div className="actions">
            <button
              className="primary"
              disabled={clip.source !== "synthetic" && !checked}
              onClick={() => perform("asr")}
            >
              Transcribe locally and compare
            </button>
            <button className="flat" onClick={() => choose(null)}>
              <X size={15} />
              Remove recording
            </button>
          </div>
        </>
      )}
      {status !== "idle" && (
        <div className="actions" role="status">
          {status === "recording" ? (
            <button className="primary stop" onClick={() => stop.current()}>
              <Square size={13} fill="currentColor" />
              Stop recording · {seconds}s
            </button>
          ) : (
            <span>
              {
                {
                  permission: "Waiting for microphone permission…",
                  loading: "Loading the sample…",
                  processing: "Whisper is transcribing locally…",
                }[status]
              }
            </span>
          )}
          <button
            className="flat"
            onClick={() => {
              task.current?.abort();
              task.current = null;
              setStatus("idle");
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {error && (
        <p className="rust" role="alert">
          {error}
        </p>
      )}
      <p className="minor">Processed only on this machine. The service does not store recordings or transcripts. Use fictional details.</p>
    </div>
  );
}
