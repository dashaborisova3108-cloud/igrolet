"""Run with python tools/local-dictation/test_server.py (no model needed)."""
from contextlib import contextmanager
import http.client
from pathlib import Path
import runpy
import sys
import threading
import types
import unittest

fake = types.ModuleType("vosk")
fake.Model = object
fake.SetLogLevel = lambda level: None
class FakeRecognizer:
    def __init__(self, *_): pass
    def AcceptWaveform(self, _): return False
    def FinalResult(self): return '{"text":"кот ищет ключ"}'
fake.KaldiRecognizer = FakeRecognizer
sys.modules["vosk"] = fake
module = runpy.run_path(str(Path(__file__).with_name("server.py")))
ORIGIN = "https://game.example.org"
KEY = "A" * 48
audio = b"\0" * 6400

@contextmanager
def speak(team=True):
    app = module["create_service"](
        object(), team=team, domain="game.example.org", key=KEY, port=0, bind="127.0.0.1"
    )
    thread = threading.Thread(target=app.serve_forever, daemon=True)
    thread.start()
    try:
        def request(path, *, origin=ORIGIN, key=KEY, body=None, length=None):
            h = {"Origin": origin, "X-Igrolet-Local-Dictation": "1", "X-Igrolet-Voice-Key": key}
            if body is not None: h["Content-Type"] = "application/octet-stream"
            if length is not None: h["Content-Length"] = str(length)
            conn = http.client.HTTPConnection("127.0.0.1", app.server_port, timeout=5)
            try:
                conn.request("GET" if path.endswith("health") else "POST", path, body=body, headers=h)
                r = conn.getresponse()
                return r.status, r.read().decode()
            finally:
                conn.close()
        yield request
    finally:
        app.shutdown()
        thread.join()
        app.server_close()

class DictationTests(unittest.TestCase):
    def test_team_authorization_and_origin(self):
        with speak() as request:
            self.assertIn("vosk-team", request("/api/dictation/health")[1])
            self.assertEqual(request("/api/dictation/authorize", key="wrong")[0], 401)
            self.assertEqual(request("/api/dictation/authorize")[0], 200)
            self.assertEqual(request("/api/dictation/transcribe", origin="https://elsewhere.test", body=audio)[0], 403)
            self.assertEqual(request("/api/dictation/transcribe", key="wrong", body=audio)[0], 401)
            status, text = request("/api/dictation/transcribe", body=audio)
            self.assertEqual(status, 200)
            self.assertIn("кот ищет ключ", text)

    def test_team_audio_size_and_limit(self):
        with speak() as request:
            self.assertEqual(request("/api/dictation/transcribe", body=b"123", length=384001)[0], 413)
            for _ in range(16):
                self.assertEqual(request("/api/dictation/transcribe", body=audio)[0], 200)
            self.assertEqual(request("/api/dictation/transcribe", body=audio)[0], 429)

    def test_local_mode_remains_separate(self):
        with speak(team=False) as request:
            self.assertEqual(request("/api/dictation/health")[0], 404)
            self.assertIn("vosk-local", request("/api/local-dictation/health")[1])
            status, _ = request("/api/local-dictation/transcribe", key="", origin="http://127.0.0.1:5176", body=audio)
            self.assertEqual(status, 200)

    def test_team_server_requires_valid_credentials(self):
        with self.assertRaises(ValueError):
            module["create_service"](object(), True, "game.example.org", "", port=0)

if __name__ == "__main__":
    unittest.main()
