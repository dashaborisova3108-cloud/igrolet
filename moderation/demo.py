import argparse
from http.server import BaseHTTPRequestHandler, HTTPServer
import json

from model import THRESHOLD, Moderator, normalize
from resources import ROOT

MAX_BODY = 65_536
MODEL_NAME = "igrolet-toxicity-v1"
MESSAGE = "Переформулируй текст без мата, оскорблений и травли."


def fields_from(body):
    if not isinstance(body, dict):
        raise ValueError()
    if set(body) == {"text"}:
        fields = [{"path": "idea", "text": body["text"]}]
    elif set(body) == {"fields"}:
        fields = body["fields"]
    else:
        raise ValueError()
    if not isinstance(fields, list) or not 1 <= len(fields) <= 24:
        raise ValueError()
    paths = set()
    total = 0
    for field in fields:
        if not isinstance(field, dict) or set(field) != {"path", "text"}:
            raise ValueError()
        path, text = field["path"], field["text"]
        if not isinstance(path, str) or not path.strip() or len(path) > 160 or path in paths:
            raise ValueError()
        if not isinstance(text, str) or len(text) > 2000 or not normalize(text):
            raise ValueError()
        path.encode("utf-8")
        text.encode("utf-8")  # JSON escapes can encode an unpaired surrogate.
        paths.add(path)
        total += len(text)
    if total > 12_000:
        raise ValueError()
    return fields


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(10)
        super().setup()

    def respond(self, status, body, content_type="application/json; charset=utf-8"):
        data = (body if isinstance(body, bytes)
                else json.dumps(body, ensure_ascii=False).encode("utf-8"))
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/":
            self.respond(200, (ROOT / "demo.html").read_bytes(), "text/html; charset=utf-8")
        elif self.path == "/health":
            self.respond(200, {"ok": True, "model": MODEL_NAME})
        else:
            self.respond(404, {"error": "NOT_FOUND"})

    def do_POST(self):
        if self.path != "/moderate":
            return self.respond(404, {"error": "NOT_FOUND"})
        if self.headers.get_content_type() != "application/json":
            return self.respond(415, {"error": "UNSUPPORTED_MEDIA_TYPE"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > MAX_BODY:
                return self.respond(413, {"error": "REQUEST_TOO_LARGE"})
            if length <= 0:
                raise ValueError()
            fields = fields_from(json.loads(self.rfile.read(length).decode("utf-8")))
        except ValueError:
            return self.respond(400, {"error": "INVALID_REQUEST"})
        except TimeoutError:
            return self.respond(408, {"error": "REQUEST_TIMEOUT"})
        try:
            scores = self.server.moderator.scores([field["text"] for field in fields])
        except Exception as error:
            print(f"Moderation failed ({type(error).__name__})", flush=True)
            return self.respond(503, {"error": "MODERATION_UNAVAILABLE"})
        results = [
            {"path": field["path"], "score": round(float(score), 6),
             "decision": "rewrite" if score >= THRESHOLD else "allow"}
            for field, score in zip(fields, scores, strict=True)
        ]
        blocked = any(row["decision"] == "rewrite" for row in results)
        self.respond(200, {
            "model": MODEL_NAME, "threshold": THRESHOLD, "allowed": not blocked,
            "results": results, "message": MESSAGE if blocked else None,
        })

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Игролёт text moderation demo (loopback only)")
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    moderator = Moderator()
    with HTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.moderator = moderator
        print(f"Demo: http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()
