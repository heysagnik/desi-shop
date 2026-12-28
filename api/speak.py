"""NeuTTS Mini 1 as a Vercel Python function, streaming raw PCM16 mono.

Run directly (`scripts/serve.mjs` does) to serve the same handler during local development.
"""

import json
import os
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 8808
DEFAULT_VOICE = "amelia"
MAX_TEXT = 600

os.environ.setdefault("NEUTTS_TELEMETRY", "0")
# Only the temp directory is writable inside a Vercel function.
if os.environ.get("VERCEL"):
    os.environ.setdefault("HF_HOME", str(Path(tempfile.gettempdir()) / "huggingface"))

_model = None
_lock = threading.Lock()


def voice():
    return os.environ.get("TTS_VOICE", DEFAULT_VOICE)


def model():
    """Loaded on first use and reused while the instance stays warm."""
    global _model
    if _model is None:
        from neutts import NeuTTSMini

        _model = NeuTTSMini()
    return _model


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        """Warms the model so the first sentence is not delayed."""
        try:
            with _lock:
                model()
        except Exception as error:
            print(f"NeuTTS failed to load: {type(error).__name__}: {error}")
            return self.send_error(503)
        body = json.dumps({"voice": voice()}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        # Requiring JSON stops other sites from posting here cross-origin.
        if self.headers.get_content_type() != "application/json":
            return self.send_error(415)
        try:
            payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            text = str(payload["text"]).strip()[:MAX_TEXT]
        except (KeyError, TypeError, ValueError):
            return self.send_error(400)
        if not text:
            return self.send_error(400)

        import numpy as np

        with _lock:
            tts = model()
            self.send_response(200)
            self.send_header("Content-Type", "application/octet-stream")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Sample-Rate", str(tts.sample_rate))
            self.end_headers()
            chunks = tts.infer_stream(text, speaker=voice())
            try:
                for chunk in chunks:
                    self.wfile.write((np.clip(chunk, -1, 1) * 32767).astype("<i2").tobytes())
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionError):
                pass  # the customer interrupted
            finally:
                chunks.close()

    def log_message(self, *args):
        pass


def load_env():
    env_file = Path(__file__).resolve().parent.parent / ".env.local"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8-sig").splitlines():
        key, _, value = line.partition("=")
        if key.strip() in ("HF_TOKEN", "TTS_VOICE") and value.strip():
            os.environ.setdefault(key.strip(), value.strip())


if __name__ == "__main__":
    load_env()
    model()
    print(f"NeuTTS ready on http://127.0.0.1:{PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), handler).serve_forever()
