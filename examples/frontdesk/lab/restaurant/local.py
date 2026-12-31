"""Loopback English ASR. Only the optional V9 study saves explicitly selected text."""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from time import perf_counter

os.environ["HF_HUB_OFFLINE"] = "1"
import numpy as np
import onnxruntime
from faster_whisper import WhisperModel, __version__

onnxruntime.disable_telemetry_events()
HERE = Path(__file__).resolve().parent
SAMPLE = HERE.parents[1] / "audio/line-04.mp3"
VOICE_STUDY = sys.argv[1:] == ["--v9"]
PORT = int(os.environ.get("LESSON_PORT", 4189 if VOICE_STUDY else 4188))
HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
MODEL = "small.en"
RATE = 16000
LOCK = Lock()


def sample_pcm():
    """Decode the bundled synthetic clip for a repeatable, browser-free run."""
    import av

    with av.open(str(SAMPLE)) as source:
        resampler = av.AudioResampler(format="flt", layout="mono", rate=RATE)
        chunks = [part.to_ndarray().tobytes() for frame in source.decode(audio=0)
                  for part in resampler.resample(frame)]
        chunks.extend(part.to_ndarray().tobytes() for part in resampler.resample(None))
    return b"".join(chunks)


def recognize(audio, model):
    # Browser decodes and resamples locally. Only samples cross this boundary.
    pcm = np.frombuffer(audio, dtype="<f4")
    if not np.isfinite(pcm).all() or np.max(np.abs(pcm)) < 0.004:
        raise ValueError("The recording has no clear speech. Check the microphone and record again.")
    before = perf_counter()
    segments, _ = model.transcribe(
        pcm.copy(), language="en", temperature=0, beam_size=5,
        condition_on_previous_text=False, vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
    )
    text = " ".join(part.text.strip() for part in segments).strip()
    if not text or len(text) > 500:
        raise ValueError("This sentence could not be recognized. Replay it and record again, or use a shorter clip.")
    return {"text": text, "asrMs": round(1000 * (perf_counter() - before)),
            "clipSeconds": round(len(pcm) / RATE, 3), "model": MODEL,
            "engine": f"faster-whisper {__version__}", "language": "en",
            "device": "cpu/int8", "beamSize": 5, "temperature": 0, "vad": True}


class Lesson(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(12)

    def reply(self, status, data, kind="application/json"):
        payload = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; "
                         "style-src 'unsafe-inline'; font-src data:; img-src data:; media-src 'self' blob:; "
                         "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(payload)

    def allowed(self):
        return self.headers.get("Host") in HOSTS and self.headers.get("Sec-Fetch-Site") != "cross-site"

    def do_GET(self):
        if self.headers.get("Host") not in HOSTS:
            return self.reply(403, {})
        if VOICE_STUDY and self.path in ("/api/v9/state", "/api/v9/results"):
            if self.headers.get("X-Frontdesk") != "v9" or not self.allowed():
                return self.reply(403, {})
            return self.reply(200, study.state() if self.path.endswith("state") else study.results())
        if self.path.split("?", 1)[0] == "/":
            return self.reply(200, page.read_bytes(), "text/html; charset=utf-8")
        if self.path == "/sample.mp3":
            return self.reply(200, SAMPLE.read_bytes(), "audio/mpeg")
        return self.reply(404, {})

    def do_POST(self):
        if not self.allowed() or self.headers.get("Origin") != "http://" + self.headers["Host"]:
            return self.reply(403, {"error": "Open this again from the local exercise page."})
        line = None
        if VOICE_STUDY and self.path.startswith("/api/v9/"):
            if self.path == "/api/v9/freeze":
                try:
                    n = int(self.headers.get("Content-Length", "0"))
                    if not 0 < n <= 2048 or self.headers.get("Content-Type") != "application/json":
                        raise ValueError()
                    return self.reply(200, study.freeze(json.loads(self.rfile.read(n))))
                except (ValueError, FileExistsError):
                    return self.reply(409, {"error": "The takes changed. Refresh and review the five lines."})
            line = self.path.removeprefix("/api/v9/").removesuffix("/file")
            if line not in study.lines or study.locked():
                return self.reply(409, {"error": "This set is already saved or the line is invalid."})
        elif self.path != "/api/transcribe":
            return self.reply(404, {})
        if self.headers.get("Content-Type") != "application/octet-stream":
            return self.reply(415, {"error": "Mono 16 kHz audio is required."})
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = 0
        if not RATE <= n <= 4 * RATE * 20 or n % 4:
            return self.reply(400, {"error": "The recording must be between 0.25 and 20 seconds."})
        pcm = self.rfile.read(n)
        if len(pcm) != n:
            return self.reply(400, {"error": "The recording is incomplete."})
        if not LOCK.acquire(blocking=False):
            return self.reply(429, {"error": "The previous clip is still being transcribed. Try again shortly."})
        try:
            result = recognize(pcm, recognizer)
            if line:
                result = study.add(line, result, "file" if self.path.endswith("/file") else "microphone")
        except ValueError as error:
            return self.reply(422, {"error": str(error)})
        except Exception:
            return self.reply(500, {"error": "Local transcription failed. Restart the exercise server."})
        finally:
            LOCK.release()
        self.reply(200, result)


if __name__ == "__main__":
    try:
        recognizer = WhisperModel(MODEL, device="cpu", compute_type="int8",
                                  local_files_only=True, cpu_threads=4)
    except OSError:
        raise SystemExit("The local small.en model was not found. Prepare the model using the restaurant exercise notes.")
    if sys.argv[1:] == ["--sample"]:
        print(json.dumps(recognize(sample_pcm(), recognizer)))
        raise SystemExit
    page = HERE.parents[3] / "reports/restaurant.html"
    if VOICE_STUDY:
        from voice_set import VoiceSet
        study = VoiceSet(page.parent)
    if not page.is_file():
        raise SystemExit("Run npm run lesson:build first")
    with ThreadingHTTPServer(("127.0.0.1", PORT), Lesson) as server:
        print(f"Restaurant exercise · http://127.0.0.1:{PORT}/ · {MODEL} · local only", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
