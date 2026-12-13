"""Optional Russian dictation. Never stores audio or its transcript."""
from collections import deque
import hashlib
import hmac
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import re
import tempfile
import time
from urllib.request import urlopen
import zipfile

from vosk import KaldiRecognizer, Model, SetLogLevel

MODEL = "vosk-model-small-ru-0.22"
MODEL_URL = "https://alphacephei.com/vosk/models/" + MODEL + ".zip"
MODEL_SHA = "961d5ff98a17f4aa6de69864d0aa71fa5bac682301d2b5d17a3f24c5c99a46d4"
PORT = 8790
ORIGIN = "http://127.0.0.1:5176"
PREFIX = "/api/local-dictation/"
RATE = 16000
MAX_BYTES = 12 * RATE * 2
TEAM_PREFIX = "/api/dictation/"
TEAM_KEY = re.compile(r"[A-Za-z0-9_-]{32,128}", re.ASCII)
DOMAIN = re.compile(r"(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}", re.ASCII)

def take_slot(history, limit, now):
    while history and history[0] <= now - 60:
        history.popleft()
    if len(history) >= limit:
        return False
    history.append(now)
    return True

def prepare_model():
    cache = Path(os.environ.get("IGROLET_VOICE_CACHE") or os.environ.get("LOCALAPPDATA") or Path.home() / ".cache")
    cache = cache / "Igrolot" / "dictation"
    cache.mkdir(parents=True, exist_ok=True)
    target = cache / MODEL
    if (target / "conf" / "model.conf").is_file() and (target / "am" / "final.mdl").is_file():
        return target
    print("Downloading the Russian speech model (about 45 MB).", flush=True)
    with tempfile.TemporaryDirectory(dir=cache) as tmp:
        tmp = Path(tmp)
        archive = tmp / "model.zip"
        digest = hashlib.sha256()
        total = 0
        with urlopen(MODEL_URL, timeout=30) as src, archive.open("wb") as out:
            while chunk := src.read(65536):
                total += len(chunk)
                if total > 55 * 1024 * 1024:
                    raise RuntimeError("Unexpected Vosk download size.")
                digest.update(chunk)
                out.write(chunk)
        if digest.hexdigest() != MODEL_SHA:
            raise RuntimeError("Vosk download checksum mismatch.")
        with zipfile.ZipFile(archive) as image:
            for name in image.namelist():
                path = (tmp / name).resolve()
                if not path.is_relative_to((tmp / MODEL).resolve()):
                    raise RuntimeError("Unexpected model archive path.")
            image.extractall(tmp)
        (tmp / MODEL).rename(target)
    return target

def transcribe(model, raw):
    recognizer = KaldiRecognizer(model, RATE)
    phrases = []
    for offset in range(0, len(raw), RATE // 2):
        if recognizer.AcceptWaveform(raw[offset:offset + RATE // 2]):
            phrases.append(json.loads(recognizer.Result()).get("text", ""))
    phrases.append(json.loads(recognizer.FinalResult()).get("text", ""))
    return " ".join(part for part in phrases if part).strip()[:500]

class LocalDictation(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def json(self, status, value):
        raw = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        try:
            self.wfile.write(raw)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        if self.path == self.server.prefix + "health":
            self.json(200, {"ok": True, "engine": self.server.engine})
        else:
            self.json(404, {"error":"NOT_FOUND"})

    def do_POST(self):
        path = self.path
        team = self.server.team
        authorize = team and path == self.server.prefix + "authorize"
        if not authorize and path != self.server.prefix + "transcribe":
            self.json(404, {"error":"NOT_FOUND"})
            return
        if (
            self.headers.get("Origin") != self.server.origin
            or self.headers.get("X-Igrolet-Local-Dictation") != "1"
            or self.headers.get("Transfer-Encoding") is not None
        ):
            self.json(403, {"error":"INVALID_ORIGIN"})
            return
        if team:
            code = self.headers.get("X-Igrolet-Voice-Key", "")
            if not TEAM_KEY.fullmatch(code) or not hmac.compare_digest(code, self.server.team_key):
                valid_attempt = take_slot(self.server.invalid_attempts, 24, time.monotonic())
                self.json(401 if valid_attempt else 429, {"error":"TEAM_CODE_REQUIRED"})
                return
        if authorize:
            if self.headers.get("Content-Length", "0") != "0":
                self.json(400, {"error":"UNEXPECTED_BODY"})
                return
            self.json(200, {"ok":True})
            return
        if self.headers.get("Content-Type") != "application/octet-stream":
            self.json(415, {"error":"INVALID_AUDIO_TYPE"})
            return
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = 0
        if not (3200 <= n <= MAX_BYTES) or n % 2:
            self.json(413, {"error":"INVALID_LENGTH"})
            return
        if team and not take_slot(self.server.voice_starts, 16, time.monotonic()):
            self.json(429, {"error":"VOICE_LIMIT"})
            return
        try:
            raw = self.rfile.read(n)
            if len(raw) != n:
                self.json(400, {"error":"INCOMPLETE_AUDIO"})
                return
            self.json(200, {"text": transcribe(self.server.model, raw)})
        except Exception:
            self.json(503, {"error":"LOCAL_RECOGNIZER_ERROR"})

def create_service(model, team=False, domain="", key="", port=PORT, bind=None):
    if team and (not DOMAIN.fullmatch(domain) or not TEAM_KEY.fullmatch(key)):
        raise ValueError("Team dictation requires a valid IGROLET_DOMAIN and IGROLET_VOICE_KEY (32–128 ASCII characters).")
    http = HTTPServer((bind or ("0.0.0.0" if team else "127.0.0.1"), port), LocalDictation)
    http.model = model
    http.team = team
    http.team_key = key
    http.origin = ("https://" + domain) if team else ORIGIN
    http.prefix = TEAM_PREFIX if team else PREFIX
    http.engine = "vosk-team" if team else "vosk-local"
    http.invalid_attempts = deque()
    http.voice_starts = deque()
    return http

if __name__ == "__main__":
    SetLogLevel(-1)
    team = os.environ.get("IGROLET_VOICE_MODE") == "team"
    domain = os.environ.get("IGROLET_DOMAIN", "")
    key = os.environ.get("IGROLET_VOICE_KEY", "")
    if team and (not DOMAIN.fullmatch(domain) or not TEAM_KEY.fullmatch(key)):
        raise SystemExit("Set IGROLET_DOMAIN and a random 32–128 character IGROLET_VOICE_KEY.")
    model = Model(str(prepare_model()))
    with create_service(model, team, domain, key) as http:
        print("TEAM VOICE READY" if team else "VOICE READY: http://127.0.0.1:8790", flush=True)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass
