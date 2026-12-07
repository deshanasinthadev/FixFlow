"""Loopback prediction endpoint for a locally trained model artifact."""

import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from repair_prediction_model import TEXT_FIELDS, predict


def create_server(model, port):
    class Handler(BaseHTTPRequestHandler):
        def reply(self, status, payload):
            data = json.dumps(payload).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if self.path == "/health":
                self.reply(200, {"status": "ready", "currency": model["currency"], "model_version": model.get("version")})
            else:
                self.reply(404, {"error": "Not found"})

        def do_POST(self):
            if self.path != "/predict":
                return self.reply(404, {"error": "Not found"})
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 8192:
                    return self.reply(413, {"error": "Invalid request size"})
                query = json.loads(self.rfile.read(size))
                if not isinstance(query, dict) or any(
                    not isinstance(query.get(field), str) or not 0 < len(query[field].strip()) <= 2000
                    for field in TEXT_FIELDS
                ):
                    raise ValueError
            except (ValueError, UnicodeError):
                return self.reply(400, {"error": "Invalid repair features"})
            result = predict(model, query)
            self.reply(200, {"suggestion": result, "currency": model["currency"],
                             "model_version": model.get("version"), "review_required": True})

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("model")
    parser.add_argument("--port", type=int, default=4191)
    args = parser.parse_args()
    artifact = json.loads(Path(args.model).read_text(encoding="utf-8"))
    with create_server(artifact, args.port) as server:
        server.serve_forever()
