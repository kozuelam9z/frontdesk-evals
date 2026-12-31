"""V9 keeps five transcripts in memory, and saves one confirmed set locally."""
import json
import os
import secrets
from datetime import datetime, timezone
from threading import Lock


class VoiceSet:
    lines = ("opening", "details", "name", "yes", "no")

    def __init__(self, folder):
        self.path = folder / "restaurant-v9-input.json"
        self.report = folder / "restaurant-v9-review.json"
        self.takes = {}
        self.lock = Lock()

    def locked(self):
        return self.path.is_file()

    def state(self):
        with self.lock:
            if self.locked():
                return {**json.loads(self.path.read_text()), "locked": True}
            return {"locked": False, "clips": self.takes.copy()}

    def results(self):
        if not self.locked() or not self.report.exists():
            return {}
        data = json.loads(self.report.read_text())
        return data if data.get("savedAt") == self.state()["savedAt"] else {}

    def add(self, line, result, source="microphone"):
        with self.lock:
            if self.locked() or line not in self.lines:
                raise ValueError("This set has already been saved or the line is invalid.")
            take = {**result, "id": secrets.token_hex(12), "source": source}
            self.takes[line] = take
            return take

    def freeze(self, request):
        with self.lock:
            if self.locked() or not isinstance(request, dict) or request.get("confirmed") is not True:
                raise ValueError()
            ids = {k: self.takes[k]["id"] for k in self.lines if k in self.takes}
            if len(ids) != len(self.lines) or request.get("ids") != ids:
                raise ValueError()
            record = {"edition": "restaurant-v9", "speakerConfirmed": True,
                      "savedAt": datetime.now(timezone.utc).isoformat(),
                      "clips": self.takes.copy()}
            tmp = self.path.with_suffix("." + secrets.token_hex(6) + ".tmp")
            with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
                json.dump(record, f, ensure_ascii=False)
            try:
                os.link(tmp, self.path)
            finally:
                tmp.unlink()
            return {**record, "locked": True}
