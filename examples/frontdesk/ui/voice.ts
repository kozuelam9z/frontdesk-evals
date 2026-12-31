/** Browser audio is deliberately half duplex. Abort ends speech, pending listens,
 * network requests, timers and microphone tracks when resetting or switching scenes. */
export function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", stop);
      resolve();
    }, ms);
    function stop() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", stop, { once: true });
  });
}
export async function post(route: string, body: BodyInit, signal: AbortSignal, kind = "application/json") {
  const resp = await fetch(route, { method: "POST", headers: { "Content-Type": kind }, body, signal });
  const data = await resp.json();
  if (!resp.ok) throw Error(data.error || "Could not process this turn.");
  return data;
}
export async function speak(text: string, signal: AbortSignal, guest = false): Promise<boolean> {
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return false;
  return new Promise<boolean>((resolve, reject) => {
    signal.throwIfAborted();
    const synth = window.speechSynthesis;
    const msg = new SpeechSynthesisUtterance(text.replace(/4821/g, "four eight two one"));
    msg.lang = "en-US";
    msg.rate = guest ? 1.12 : 1.05;
    msg.pitch = guest ? 0.93 : 1.07;
    const list = synth.getVoices().filter((x) => x.lang.startsWith("en"));
    const voice =
      list.find((v) =>
        guest
          ? /Daniel|Alex|Google UK English Male|David/i.test(v.name)
          : /Samantha|Ava|Google US English|Zira/i.test(v.name)
      ) || list[guest ? 1 : 0];
    if (voice) msg.voice = voice;
    const timer = setTimeout(
      () => {
        finish(false);
        synth.cancel();
      },
      Math.max(7000, text.length * 120)
    );
    function finish(ok: boolean) {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      msg.onend = msg.onerror = null;
      resolve(ok);
    }
    function stop() {
      reject(signal.reason);
      finish(false);
      synth.cancel();
    }
    signal.addEventListener("abort", stop, { once: true });
    msg.onend = () => finish(true);
    msg.onerror = () => finish(false);
    synth.speak(msg);
  });
}

export function browserListen(signal: AbortSignal, onPartial: (s: string) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const w = window as any;
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition)
      return reject(
        Error("Voice input is unavailable here. Try Chrome on localhost, type a reply or play the sample.")
      );
    signal.throwIfAborted();
    const rec = new Recognition();
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    const timer = setTimeout(() => fail("No speech detected. Try again or type a reply."), 16000);
    function cleanup() {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      rec.onresult = rec.onerror = rec.onend = null;
      try {
        rec.abort();
      } catch {}
    }
    function stop() {
      cleanup();
      reject(signal.reason);
    }
    function fail(msg: string) {
      cleanup();
      reject(Error(msg));
    }
    signal.addEventListener("abort", stop, { once: true });
    rec.onresult = (e: any) => {
      const r = e.results[e.results.length - 1],
        text = r[0].transcript.trim();
      if (r.isFinal && text) {
        cleanup();
        resolve(text);
      } else onPartial(text);
    };
    rec.onerror = (e: any) =>
      fail(
        e.error === "not-allowed" || e.error === "service-not-allowed"
          ? "Microphone access was denied. Allow it in Chrome or type a reply."
          : e.error === "network"
            ? "Browser speech recognition is offline. Type a reply or play the sample."
            : "I didn't catch that. Try again or type a reply."
      );
    rec.onend = () => fail("No speech heard. Start again or type your reply.");
    try {
      rec.start();
    } catch {
      fail("Microphone unavailable. Type a reply or play the sample.");
    }
  });
}

export async function recordTurn(signal: AbortSignal, ready: (stop: () => void) => void) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw Error("Recording unavailable. Use localhost or type your reply.");
  const audio = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
  let ctx: AudioContext | undefined;
  try {
    signal.throwIfAborted();
    const mime = ["audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t));
    if (!mime) throw Error("No supported recording format. Type your reply.");
    const rec = new MediaRecorder(audio, { mimeType: mime });
    const chunks: Blob[] = [];
    let meter: AnalyserNode | undefined;
    try {
      ctx = new AudioContext();
      meter = ctx.createAnalyser();
      meter.fftSize = 1024;
      ctx.createMediaStreamSource(audio).connect(meter);
    } catch {
      /* Done speaking still works. */
    }
    const data = new Uint8Array(1024);
    let spoken = 0,
      quiet = 0;
    return await new Promise<Blob>((resolve, reject) => {
      signal.throwIfAborted();
      const timer = setTimeout(done, 15000);
      const vad = setInterval(() => {
        if (!meter) return;
        meter.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += (v - 128) ** 2;
        if (Math.sqrt(sum / data.length) > 3) {
          spoken++;
          quiet = 0;
        } else if (spoken > 2 && ++quiet > 15) done();
      }, 60);
      function clear() {
        clearTimeout(timer);
        clearInterval(vad);
        signal.removeEventListener("abort", cancel);
      }
      function done() {
        if (rec.state === "recording") rec.stop();
        clear();
      }
      function cancel() {
        done();
        reject(signal.reason);
      }
      signal.addEventListener("abort", cancel, { once: true });
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = () => {
        clear();
        resolve(new Blob(chunks, { type: mime }));
      };
      rec.onerror = () => {
        clear();
        reject(Error("Recording failed. Please type instead."));
      };
      try {
        rec.start();
        ready(done);
      } catch (e) {
        clear();
        reject(e);
      }
    });
  } finally {
    audio.getTracks().forEach((track) => track.stop());
    ctx?.close().catch(() => {});
  }
}

declare const SAMPLE_AUDIO: Record<string, string>;
// Synthetic clips are keyed by the exact spoken sentence. Edited text falls through to speech synthesis.
let player: HTMLAudioElement | undefined;
export function silence() {
  window.speechSynthesis?.cancel();
  if (player) {
    player.pause();
    player.dispatchEvent(new Event("ended"));
  }
}
export async function playClip(text: string, signal: AbortSignal): Promise<boolean> {
  if (!Object.hasOwn(SAMPLE_AUDIO, text)) return false;
  signal.throwIfAborted();
  const clip = (player ??= new Audio());
  return new Promise<boolean>((resolve, reject) => {
    let timeout = setTimeout(() => finish(false), 16000);
    function finish(ok: boolean) {
      clearTimeout(timeout);
      signal.removeEventListener("abort", stop);
      clip.onended = clip.onerror = null;
      clip.pause();
      resolve(ok);
    }
    function stop() {
      reject(signal.reason);
      finish(false);
    }
    signal.addEventListener("abort", stop, { once: true });
    clip.onended = () => finish(true);
    clip.onerror = () => finish(false);
    clip.src = "data:audio/mpeg;base64," + SAMPLE_AUDIO[text];
    clip.play().catch(() => {
      if (!signal.aborted) finish(false);
    });
  });
}
