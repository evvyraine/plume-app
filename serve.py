"""Local development server with byte ranges for resumable model downloads."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import re

root = Path(__file__).resolve().parent
if not (root / "dist" / "index.html").exists():
    raise SystemExit("Сначала выполните npm ci и npm run build")
os.chdir(root / "dist")


class Handler(SimpleHTTPRequestHandler):
    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (ConnectionResetError, BrokenPipeError):
            pass  # A paused or cancelled download closes the HTTP stream.

    def do_GET(self):
        path = Path(self.translate_path(self.path))
        match = re.fullmatch(r"bytes=(\d+)-", self.headers.get("Range", ""))
        if not (match and path.is_file() and path.name.endswith(".tzf.gz")):
            return super().do_GET()
        start = int(match[1])
        size = path.stat().st_size
        if start >= size:
            self.send_error(416)
            return
        self.send_response(206)
        self.send_header("Content-Type", "application/octet-stream")
        self.send_header("Content-Length", str(size - start))
        self.send_header("Content-Range", f"bytes {start}-{size - 1}/{size}")
        self.end_headers()
        with path.open("rb") as stream:
            stream.seek(start)
            self.copyfile(stream, self.wfile)


if __name__ == "__main__":
    print("Plume — http://127.0.0.1:8080", flush=True)
    ThreadingHTTPServer(("127.0.0.1", 8080), Handler).serve_forever()
