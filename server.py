#!/usr/bin/env python3
"""Road to Glory: Gridiron — local game server.

Serves the game at http://localhost:8000 and stores saves as JSON files in ./saves/
Standard library only. Run:  python3 server.py   (or: python server.py on Windows)
"""
import http.server, json, os, re, socketserver, sys, threading, webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
SAVES = os.path.join(ROOT, "saves")
os.makedirs(SAVES, exist_ok=True)
SLOT = re.compile(r"^[a-z0-9_-]{1,32}$")
PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8000)


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        if "/api/" in (args[0] if args else ""):
            return  # keep the console quiet during autosaves
        super().log_message(fmt, *args)

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _slot(self):
        slot = self.path.split("?")[0].rstrip("/").split("/")[-1]
        return slot if SLOT.match(slot) else None

    def do_GET(self):
        if self.path.startswith("/api/saves"):
            out = []
            for f in sorted(os.listdir(SAVES)):
                if f.endswith(".json"):
                    try:
                        with open(os.path.join(SAVES, f)) as fh:
                            d = json.load(fh)
                        out.append({"slot": f[:-5], "meta": d.get("_meta"), "savedAt": d.get("_savedAt")})
                    except Exception:
                        pass
            return self._json(200, out)
        if self.path.startswith("/api/save/"):
            slot = self._slot()
            p = os.path.join(SAVES, f"{slot}.json") if slot else None
            if not p or not os.path.exists(p):
                return self._json(200, None)  # empty slot
            with open(p, "rb") as fh:
                body = fh.read()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        return super().do_GET()

    def do_POST(self):
        if not self.path.startswith("/api/save/"):
            return self._json(404, {"error": "not found"})
        slot = self._slot()
        if not slot:
            return self._json(400, {"error": "bad slot"})
        n = int(self.headers.get("Content-Length", 0))
        if n <= 0 or n > 10_000_000:
            return self._json(400, {"error": "bad size"})
        raw = self.rfile.read(n)
        try:
            json.loads(raw)
        except Exception:
            return self._json(400, {"error": "invalid json"})
        p = os.path.join(SAVES, f"{slot}.json")
        if os.path.exists(p) and slot != "auto":
            os.replace(p, p + ".bak")  # keep one backup per manual slot
        tmp = p + ".tmp"
        with open(tmp, "wb") as fh:
            fh.write(raw)
        os.replace(tmp, p)  # atomic write: a crash never leaves a half-written save
        return self._json(200, {"ok": True})

    def do_DELETE(self):
        slot = self._slot()
        p = os.path.join(SAVES, f"{slot}.json") if slot else None
        if p and os.path.exists(p):
            os.remove(p)
        return self._json(200, {"ok": True})


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


if __name__ == "__main__":
    srv = Server(("127.0.0.1", PORT), Handler)
    url = f"http://localhost:{PORT}"
    print(f"Road to Glory running at {url}  (saves -> {SAVES})  Ctrl+C to quit")
    if "--no-browser" not in sys.argv:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nbye")
