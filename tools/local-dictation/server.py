"""Optional loopback-only Russian dictation. Never stores audio or its transcript."""
import hashlib
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os
from pathlib import Path
import tempfile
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
        if self.path == PREFIX + "health":
            self.json(200, {"ok": True, "engine": "vosk-local"})
        else:
            self.json(404, {"error":"NOT_FOUND"})

    def do_POST(self):
        if self.path != PREFIX + "transcribe":
            self.json(404, {"error":"NOT_FOUND"})
            return
        if (
            self.headers.get("Origin") != ORIGIN
            or self.headers.get("X-Igrolet-Local-Dictation") != "1"
            or self.headers.get("Content-Type") != "application/octet-stream"
            or self.headers.get("Transfer-Encoding") is not None
        ):
            self.json(403, {"error":"LOCAL_ONLY"})
            return
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = 0
        if not (3200 <= n <= MAX_BYTES) or n % 2:
            self.json(413, {"error":"INVALID_LENGTH"})
            return
        try:
            raw = self.rfile.read(n)
            if len(raw) != n:
                self.json(400, {"error":"INCOMPLETE_AUDIO"})
                return
            self.json(200, {"text": transcribe(self.server.model, raw)})
        except Exception:
            self.json(503, {"error":"LOCAL_RECOGNIZER_ERROR"})

if __name__ == "__main__":
    SetLogLevel(-1)
    model = Model(str(prepare_model()))
    with HTTPServer(("127.0.0.1", PORT), LocalDictation) as http:
        http.model = model
        print("VOICE READY: http://127.0.0.1:8790", flush=True)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass
